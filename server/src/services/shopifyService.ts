import fs from 'fs';
import { env } from '../config/env.js';
import { stateStore } from '../store/stateStore.js';
import { splitRowMetafields } from './vipSchemaService.js';
import { compareTitleWithSheet } from './qaService.js';
import {
  MasterSheetRow,
  NormalizedProductPayload,
  ProcessedImageResult,
  ShopifyCollectionRecord,
  ShopifyProductRecord,
} from '../types/index.js';

function getActiveShopifyCreds() {
  const conn = stateStore.getStoreConnection();
  const domain = (conn.shopifyStoreDomain || env.shopifyStoreDomain)
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .trim();
  const token = (conn.shopifyAdminAccessToken || env.shopifyAdminAccessToken).trim();
  const apiVersion = (conn.shopifyApiVersion || env.shopifyApiVersion || '2025-01').trim();
  const storefrontUrl = (
    conn.shopifyStorefrontUrl ||
    env.shopifyStorefrontUrl ||
    `https://${domain}`
  ).replace(/\/$/, '');

  return {
    mode: conn.mode,
    domain,
    token,
    apiVersion,
    storefrontUrl,
    isLive: conn.mode === 'live' && Boolean(domain) && Boolean(token),
  };
}

const resolvedMyshopifyCache = new Map<string, string>();

async function resolveMyshopifyDomain(rawDomain: string): Promise<string> {
  const cleaned = rawDomain
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .trim()
    .toLowerCase();
  if (!cleaned || cleaned.endsWith('.myshopify.com')) {
    return cleaned;
  }
  const cached = resolvedMyshopifyCache.get(cleaned);
  if (cached) return cached;

  try {
    const res = await fetch(`https://${cleaned}/meta.json`);
    if (res.ok) {
      const meta = (await res.json()) as { myshopify_domain?: string };
      if (meta.myshopify_domain && meta.myshopify_domain.endsWith('.myshopify.com')) {
        resolvedMyshopifyCache.set(cleaned, meta.myshopify_domain.toLowerCase());
        return meta.myshopify_domain.toLowerCase();
      }
    }
  } catch {
    // Fallback to /admin redirect check below
  }

  try {
    const res = await fetch(`https://${cleaned}/admin`, { redirect: 'manual' });
    const loc = res.headers.get('location') || '';
    const match = loc.match(/https?:\/\/([a-z0-9-]+\.myshopify\.com)/i);
    if (match?.[1]) {
      resolvedMyshopifyCache.set(cleaned, match[1].toLowerCase());
      return match[1].toLowerCase();
    }
  } catch {
    // Keep original domain
  }

  return cleaned;
}

async function shopifyGraphQL<T>(
  query: string,
  variables: Record<string, unknown> = {},
  overrideCreds?: { domain: string; token: string; apiVersion?: string }
): Promise<T> {
  const creds = getActiveShopifyCreds();
  const rawDomain = (overrideCreds?.domain || creds.domain)
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
    .trim();
  const token = (overrideCreds?.token || creds.token).trim();
  const version = overrideCreds?.apiVersion || creds.apiVersion;

  if (!rawDomain || !token) {
    throw new Error('Shopify store domain and Admin API Access Token are required.');
  }

  const domain = await resolveMyshopifyDomain(rawDomain);
  const endpoint = `https://${domain}/admin/api/${version}/graphql.json`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Access-Token': token,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Shopify GraphQL HTTP ${res.status}: ${body.slice(0, 350)}`);
  }

  const json = (await res.json()) as {
    data?: T;
    errors?: Array<{ message: string }>;
  };

  if (json.errors?.length) {
    throw new Error(`Shopify GraphQL Error: ${json.errors.map((e) => e.message).join('; ')}`);
  }
  if (!json.data) {
    throw new Error('Shopify GraphQL returned empty data.');
  }
  return json.data;
}

/**
 * Live connection tester for Dummy / Dev / Production Shopify Stores.
 * Verifies store identity, currency, plan, and Online Store publication channel.
 */
export async function testShopifyStoreConnection(override?: {
  domain: string;
  token: string;
  apiVersion?: string;
}): Promise<{
  ok: boolean;
  shopName?: string;
  myshopifyDomain?: string;
  primaryDomain?: string;
  currencyCode?: string;
  planName?: string;
  onlineStorePublicationId?: string | null;
  productCountSample?: number;
  error?: string;
}> {
  try {
    const query = `
      query testStoreConnection {
        shop {
          name
          myshopifyDomain
          primaryDomain { url }
          currencyCode
          plan { displayName }
        }
        publications(first: 15) {
          edges { node { id name } }
        }
        productsCount { count }
      }
    `;

    const data = await shopifyGraphQL<{
      shop: {
        name: string;
        myshopifyDomain: string;
        primaryDomain?: { url: string };
        currencyCode: string;
        plan?: { displayName: string };
      };
      publications: { edges: Array<{ node: { id: string; name: string } }> };
      productsCount?: { count: number };
    }>(query, {}, override);

    const onlineStore = data.publications.edges.find((e) =>
      e.node.name.toLowerCase().includes('online store')
    );

    return {
      ok: true,
      shopName: data.shop.name,
      myshopifyDomain: data.shop.myshopifyDomain,
      primaryDomain: data.shop.primaryDomain?.url || `https://${data.shop.myshopifyDomain}`,
      currencyCode: data.shop.currencyCode,
      planName: data.shop.plan?.displayName || 'Shopify Store',
      onlineStorePublicationId: onlineStore?.node.id || null,
      productCountSample: data.productsCount?.count ?? 0,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Shopify connection failed',
    };
  }
}

async function uploadImagesToShopifyStaged(
  images: ProcessedImageResult[]
): Promise<Array<{ resourceUrl: string; alt: string; image: ProcessedImageResult }>> {
  const validImages = images.filter(
    (img) => img.status === 'processed' && fs.existsSync(img.localPath)
  );
  if (validImages.length === 0) return [];

  const stagedInput = validImages.map((img) => ({
    resource: 'IMAGE',
    filename: img.seoFilename,
    mimeType: img.format === 'jpeg' ? 'image/jpeg' : 'image/webp',
    fileSize: String(img.processedBytes),
    httpMethod: 'POST',
  }));

  const stagedMutation = `
    mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {
      stagedUploadsCreate(input: $input) {
        stagedTargets {
          url
          resourceUrl
          parameters { name value }
        }
        userErrors { field message }
      }
    }
  `;

  const stagedData = await shopifyGraphQL<{
    stagedUploadsCreate: {
      stagedTargets: Array<{
        url: string;
        resourceUrl: string;
        parameters: Array<{ name: string; value: string }>;
      }>;
      userErrors: Array<{ field: string[]; message: string }>;
    };
  }>(stagedMutation, { input: stagedInput });

  if (stagedData.stagedUploadsCreate.userErrors?.length) {
    throw new Error(
      `Staged upload error: ${stagedData.stagedUploadsCreate.userErrors.map((e) => e.message).join('; ')}`
    );
  }

  const uploaded: Array<{ resourceUrl: string; alt: string; image: ProcessedImageResult }> = [];
  const targets = stagedData.stagedUploadsCreate.stagedTargets;

  for (let i = 0; i < validImages.length; i++) {
    const img = validImages[i];
    const target = targets[i];
    if (!target) continue;

    const form = new FormData();
    for (const p of target.parameters) {
      form.append(p.name, p.value);
    }
    const fileBuf = fs.readFileSync(img.localPath);
    const mime = img.format === 'jpeg' ? 'image/jpeg' : 'image/webp';
    form.append('file', new Blob([fileBuf], { type: mime }), img.seoFilename);

    const uploadRes = await fetch(target.url, {
      method: 'POST',
      body: form,
    });
    if (!uploadRes.ok) {
      throw new Error(
        `Shopify staged media upload failed for ${img.seoFilename} (HTTP ${uploadRes.status})`
      );
    }
    uploaded.push({
      resourceUrl: target.resourceUrl,
      alt: img.altText,
      image: img,
    });
  }

  return uploaded;
}

async function resolveOnlineStorePublicationId(): Promise<string> {
  const fromUi = stateStore.getStoreConnection().shopifyOnlineStorePublicationId?.trim();
  if (fromUi) return fromUi;
  if (env.shopifyOnlineStorePublicationId) {
    return env.shopifyOnlineStorePublicationId;
  }
  const query = `
    query getPublications {
      publications(first: 20) {
        edges { node { id name } }
      }
    }
  `;
  const data = await shopifyGraphQL<{
    publications: { edges: Array<{ node: { id: string; name: string } }> };
  }>(query);

  const onlineStore = data.publications.edges.find((e) =>
    e.node.name.toLowerCase().includes('online store')
  );
  if (!onlineStore) {
    throw new Error('Could not find "Online Store" publication channel in Shopify.');
  }
  return onlineStore.node.id;
}

/**
 * Full cursor-paginated Shopify Products fetch (beats Matrixify limits!).
 * Fetches products, all variants (with options, weights, barcodes, read-only stock),
 * media/images (URL, dimensions, alt text), SEO, and Metafields.
 */
export async function listShopifyProducts(maxPages = 20): Promise<ShopifyProductRecord[]> {
  const creds = getActiveShopifyCreds();
  if (!creds.isLive) {
    return stateStore.getShopifyProducts();
  }

  const query = `
    query listProductsPaginated($first: Int!, $after: String) {
      products(first: $first, after: $after, sortKey: UPDATED_AT, reverse: true) {
        pageInfo { hasNextPage endCursor }
        edges {
          node {
            id
            handle
            title
            descriptionHtml
            vendor
            productType
            templateSuffix
            tags
            status
            onlineStoreUrl
            onlineStorePreviewUrl
            seo { title description }
            createdAt
            updatedAt
            variants(first: 50) {
              edges {
                node {
                  id
                  sku
                  title
                  price
                  compareAtPrice
                  barcode
                  inventoryQuantity
                  selectedOptions { name value }
                  inventoryItem {
                    measurement {
                      weight { value unit }
                    }
                  }
                  metafields(first: 40) {
                    edges {
                      node { namespace key type value }
                    }
                  }
                }
              }
            }
            media(first: 25) {
              edges {
                node {
                  ... on MediaImage {
                    id
                    status
                    alt
                    image { url width height }
                  }
                }
              }
            }
            metafields(first: 25) {
              edges {
                node { namespace key type value }
              }
            }
          }
        }
      }
    }
  `;

  type GraphProductNode = {
    id: string;
    handle: string;
    title: string;
    descriptionHtml: string;
    vendor: string;
    productType: string;
    templateSuffix?: string | null;
    tags: string[];
    status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
    onlineStoreUrl: string | null;
    onlineStorePreviewUrl: string | null;
    seo: { title: string | null; description: string | null };
    createdAt: string;
    updatedAt: string;
    variants: {
      edges: Array<{
        node: {
          id: string;
          sku: string | null;
          title: string;
          price: string;
          compareAtPrice: string | null;
          barcode: string | null;
          inventoryQuantity: number | null;
          selectedOptions?: Array<{ name: string; value: string }>;
          inventoryItem?: {
            measurement?: {
              weight?: { value: number; unit: string } | null;
            } | null;
          } | null;
          metafields?: {
            edges: Array<{
              node: { namespace: string; key: string; type: string; value: string };
            }>;
          };
        };
      }>;
    };
    media: {
      edges: Array<{
        node: {
          id?: string;
          status?: 'READY' | 'PROCESSING' | 'FAILED';
          alt?: string | null;
          image?: { url: string; width: number; height: number } | null;
        };
      }>;
    };
    metafields?: {
      edges: Array<{
        node: { namespace: string; key: string; type: string; value: string };
      }>;
    };
  };

  const results: ShopifyProductRecord[] = [];
  let cursor: string | null = null;
  let page = 0;

  while (page < maxPages) {
    const data: {
      products: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        edges: Array<{ node: GraphProductNode }>;
      };
    } = await shopifyGraphQL(query, { first: 100, after: cursor });

    for (const { node } of data.products.edges) {
      results.push({
        id: node.id,
        handle: node.handle,
        title: node.title,
        descriptionHtml: node.descriptionHtml || '',
        vendor: node.vendor || '',
        productType: node.productType || '',
        templateSuffix: node.templateSuffix || '',
        tags: node.tags || [],
        status: node.status,
        publishedToOnlineStore: Boolean(node.onlineStoreUrl),
        onlineStoreUrl: node.onlineStoreUrl,
        onlineStorePreviewUrl:
          node.onlineStorePreviewUrl ||
          node.onlineStoreUrl ||
          `${creds.storefrontUrl}/products/${node.handle}`,
        seo: {
          title: node.seo?.title || '',
          description: node.seo?.description || '',
        },
        variants: node.variants.edges.map(({ node: v }) => {
          const opts = v.selectedOptions || [];
          const weightObj = v.inventoryItem?.measurement?.weight;
          return {
            id: v.id,
            sku: v.sku || '',
            title: v.title,
            price: v.price,
            compareAtPrice: v.compareAtPrice,
            barcode: v.barcode,
            option1Name: opts[0]?.name,
            option1Value: opts[0]?.value,
            option2Name: opts[1]?.name,
            option2Value: opts[1]?.value,
            option3Name: opts[2]?.name,
            option3Value: opts[2]?.value,
            weight: weightObj?.value,
            weightUnit: weightObj?.unit,
            metafields: (v.metafields?.edges || []).map((m) => m.node),
            inventoryQuantityReadOnly: v.inventoryQuantity ?? 0,
          };
        }),
        images: node.media.edges
          .filter((e) => e.node.image?.url)
          .map((e, idx) => ({
            id: e.node.id || `media-${idx}`,
            position: idx + 1,
            url: e.node.image!.url,
            altText: e.node.alt || '',
            width: e.node.image!.width || 0,
            height: e.node.image!.height || 0,
            status: e.node.status || 'READY',
          })),
        metafields: (node.metafields?.edges || []).map((m) => m.node),
        createdAt: node.createdAt,
        updatedAt: node.updatedAt,
      });
    }

    if (!data.products.pageInfo.hasNextPage || !data.products.pageInfo.endCursor) {
      break;
    }
    cursor = data.products.pageInfo.endCursor;
    page += 1;
  }

  return results;
}

export interface SkuStatusResult {
  sku: string;
  found: boolean;
  productId?: string;
  title?: string;
  handle?: string;
  vendor?: string;
  status?: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  publishedToOnlineStore?: boolean;
  /** Active + published to Online Store = visible to shoppers. */
  isLive: boolean;
  adminUrl?: string;
}

/**
 * Bulk "is it live?" check: takes a list of SKUs and returns the Shopify product
 * status and Online Store publish state for each one. Read-only.
 * Batches SKUs into OR-queries so 100+ SKUs need only a handful of API calls.
 */
export async function lookupSkuStatuses(rawSkus: string[]): Promise<SkuStatusResult[]> {
  const skus = Array.from(
    new Set(rawSkus.map((s) => s.trim()).filter(Boolean))
  );
  const creds = getActiveShopifyCreds();
  const byLowerSku = new Map<string, SkuStatusResult>();

  if (!creds.isLive) {
    for (const p of stateStore.getShopifyProducts()) {
      for (const v of p.variants) {
        if (!v.sku) continue;
        byLowerSku.set(v.sku.toLowerCase(), {
          sku: v.sku,
          found: true,
          productId: p.id,
          title: p.title,
          handle: p.handle,
          vendor: p.vendor,
          status: p.status,
          publishedToOnlineStore: p.publishedToOnlineStore,
          isLive: p.status === 'ACTIVE' && p.publishedToOnlineStore,
        });
      }
    }
  } else {
    const publicationId = await resolveOnlineStorePublicationId();
    const shopDomain = await resolveMyshopifyDomain(creds.domain);
    const storeHandle = shopDomain.replace(/\.myshopify\.com$/, '');
    const query = `
      query skuStatus($query: String!, $pub: ID!) {
        productVariants(first: 250, query: $query) {
          edges {
            node {
              sku
              product {
                id
                title
                handle
                vendor
                status
                publishedOnPublication(publicationId: $pub)
              }
            }
          }
        }
      }
    `;
    type Node = {
      sku: string | null;
      product: {
        id: string;
        title: string;
        handle: string;
        vendor: string;
        status: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
        publishedOnPublication: boolean;
      };
    };

    const CHUNK = 40; // keeps the search query string well under Shopify limits
    for (let i = 0; i < skus.length; i += CHUNK) {
      const chunk = skus.slice(i, i + CHUNK);
      const q = chunk.map((s) => `sku:"${s.replace(/"/g, '\\"')}"`).join(' OR ');
      const data = await shopifyGraphQL<{ productVariants: { edges: Array<{ node: Node }> } }>(
        query,
        { query: q, pub: publicationId }
      );
      for (const { node } of data.productVariants.edges) {
        if (!node.sku) continue;
        const p = node.product;
        const numericId = p.id.split('/').pop();
        byLowerSku.set(node.sku.toLowerCase(), {
          sku: node.sku,
          found: true,
          productId: p.id,
          title: p.title,
          handle: p.handle,
          vendor: p.vendor,
          status: p.status,
          publishedToOnlineStore: p.publishedOnPublication,
          isLive: p.status === 'ACTIVE' && p.publishedOnPublication,
          adminUrl: `https://admin.shopify.com/store/${storeHandle}/products/${numericId}`,
        });
      }
    }
  }

  // Shopify's sku: search is a prefix/fuzzy match, so only accept exact SKU matches.
  return skus.map(
    (sku) => byLowerSku.get(sku.toLowerCase()) || { sku, found: false, isLive: false }
  );
}

export async function listShopifyCollections(maxPages = 10): Promise<ShopifyCollectionRecord[]> {
  const creds = getActiveShopifyCreds();
  if (!creds.isLive) {
    return stateStore.getShopifyCollections();
  }

  const query = `
    query listCollectionsPaginated($first: Int!, $after: String) {
      collections(first: $first, after: $after) {
        pageInfo { hasNextPage endCursor }
        edges {
          node {
            id
            title
            handle
            productsCount { count }
            ruleSet {
              appliedDisjunctively
              rules { column relation condition }
            }
          }
        }
      }
    }
  `;

  const results: ShopifyCollectionRecord[] = [];
  let cursor: string | null = null;
  let page = 0;

  while (page < maxPages) {
    const data: {
      collections: {
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
        edges: Array<{
          node: {
            id: string;
            title: string;
            handle: string;
            productsCount?: { count: number };
            ruleSet?: {
              rules: Array<{ column: string; relation: string; condition: string }>;
            } | null;
          };
        }>;
      };
    } = await shopifyGraphQL(query, { first: 100, after: cursor });

    for (const { node } of data.collections.edges) {
      const isSmart = Boolean(node.ruleSet?.rules?.length);
      const rules = isSmart
        ? node.ruleSet!.rules.map((r) => `${r.column} ${r.relation} ${r.condition}`).join('; ')
        : 'Manual Curation';
      results.push({
        id: node.id,
        title: node.title,
        handle: node.handle,
        collectionType: isSmart ? 'Smart' : 'Manual',
        ruleConditions: rules,
        productCount: node.productsCount?.count ?? 0,
        publishStatus: 'Published',
      });
    }

    if (!data.collections.pageInfo.hasNextPage || !data.collections.pageInfo.endCursor) {
      break;
    }
    cursor = data.collections.pageInfo.endCursor;
    page += 1;
  }

  return results;
}

export async function getShopifyProductById(productId: string): Promise<ShopifyProductRecord | null> {
  const creds = getActiveShopifyCreds();
  if (!creds.isLive) {
    return stateStore.getShopifyProducts().find((p) => p.id === productId) || null;
  }

  const query = `
    query getProduct($id: ID!) {
      product(id: $id) {
        id
        handle
        title
        descriptionHtml
        vendor
        productType
        templateSuffix
        tags
        status
        onlineStoreUrl
        onlineStorePreviewUrl
        seo { title description }
        createdAt
        updatedAt
        variants(first: 50) {
          edges {
            node {
              id
              sku
              title
              price
              compareAtPrice
              barcode
              inventoryQuantity
              selectedOptions { name value }
              inventoryItem {
                measurement {
                  weight { value unit }
                }
              }
              metafields(first: 40) {
                edges {
                  node { namespace key type value }
                }
              }
            }
          }
        }
        media(first: 50) {
          edges {
            node {
              ... on MediaImage {
                id
                status
                alt
                image { url width height }
              }
            }
          }
        }
        metafields(first: 50) {
          edges {
            node { namespace key type value }
          }
        }
      }
    }
  `;

  const data = await shopifyGraphQL<{ product: any }>(query, { id: productId });
  const node = data.product;
  if (!node) return null;

  return {
    id: node.id,
    handle: node.handle,
    title: node.title,
    descriptionHtml: node.descriptionHtml || '',
    vendor: node.vendor || '',
    productType: node.productType || '',
    templateSuffix: node.templateSuffix || '',
    tags: node.tags || [],
    status: node.status,
    publishedToOnlineStore: Boolean(node.onlineStoreUrl),
    onlineStoreUrl: node.onlineStoreUrl,
    onlineStorePreviewUrl:
      node.onlineStorePreviewUrl ||
      node.onlineStoreUrl ||
      `${creds.storefrontUrl}/products/${node.handle}`,
    seo: {
      title: node.seo?.title || '',
      description: node.seo?.description || '',
    },
    variants: (node.variants?.edges || []).map(({ node: v }: any) => {
      const opts = v.selectedOptions || [];
      const weightObj = v.inventoryItem?.measurement?.weight;
      return {
        id: v.id,
        sku: v.sku || '',
        title: v.title,
        price: v.price,
        compareAtPrice: v.compareAtPrice,
        barcode: v.barcode,
        option1Name: opts[0]?.name,
        option1Value: opts[0]?.value,
        option2Name: opts[1]?.name,
        option2Value: opts[1]?.value,
        option3Name: opts[2]?.name,
        option3Value: opts[2]?.value,
        weight: weightObj?.value,
        weightUnit: weightObj?.unit,
        metafields: (v.metafields?.edges || []).map((m: any) => m.node),
        inventoryQuantityReadOnly: v.inventoryQuantity ?? 0,
      };
    }),
    images: (node.media?.edges || [])
      .filter((e: any) => e.node?.image?.url)
      .map((e: any, idx: number) => ({
        id: e.node.id || `media-${idx}`,
        position: idx + 1,
        url: e.node.image.url,
        altText: e.node.alt || '',
        width: e.node.image.width || 0,
        height: e.node.image.height || 0,
        status: e.node.status || 'READY',
      })),
    metafields: (node.metafields?.edges || []).map((m: any) => m.node),
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
  };
}

async function setMetafieldsInBatches(
  inputs: Array<{ ownerId: string; namespace: string; key: string; type: string; value: string }>
): Promise<void> {
  if (inputs.length === 0) return;
  const mutation = `
    mutation metafieldsSet($metafields: [MetafieldsSetInput!]!) {
      metafieldsSet(metafields: $metafields) {
        metafields { id namespace key }
        userErrors { field message }
      }
    }
  `;
  for (let i = 0; i < inputs.length; i += 25) {
    const batch = inputs.slice(i, i + 25);
    const res = await shopifyGraphQL<{
      metafieldsSet: { userErrors: Array<{ field: string[]; message: string }> };
    }>(mutation, { metafields: batch });
    if (res.metafieldsSet.userErrors?.length) {
      throw new Error(
        `Shopify metafieldsSet failed: ${res.metafieldsSet.userErrors.map((e) => e.message).join('; ')}`
      );
    }
  }
}

async function attachProductToCustomCollections(
  productId: string,
  collectionHandles: string[]
): Promise<void> {
  if (!collectionHandles.length) return;
  const lookupQuery = `
    query getCollectionByHandle($handle: String!) {
      collectionByHandle(handle: $handle) { id handle }
    }
  `;
  const addMutation = `
    mutation collectionAddProducts($id: ID!, $productIds: [ID!]!) {
      collectionAddProducts(id: $id, productIds: $productIds) {
        userErrors { field message }
      }
    }
  `;
  for (const handle of collectionHandles) {
    try {
      const colData = await shopifyGraphQL<{ collectionByHandle: { id: string } | null }>(
        lookupQuery,
        { handle }
      );
      if (colData.collectionByHandle?.id) {
        await shopifyGraphQL(addMutation, {
          id: colData.collectionByHandle.id,
          productIds: [productId],
        });
      }
    } catch {
      // Non-fatal if a reference collection handle does not exist on a dev store
    }
  }
}

/**
 * Pushes a grouped multi-variant (or single-variant) product to Shopify strictly in DRAFT state:
 * 1) Data upload first: Product + Options + Variants + Product Metafields + Variant Metafields
 * 2) Images upload second: Staged Drive/processed images -> productCreateMedia -> productVariantAppendMedia -> variant custom.gallery
 * 3) Custom Collections linking
 * NEVER sends inventory/stock quantities (Unicommerce owns stock exclusively).
 */
export async function createOrUpdateShopifyProductGroupDraft(params: {
  groupRows: MasterSheetRow[];
  normalized: NormalizedProductPayload;
  processedImagesBySku: Map<string, ProcessedImageResult[]>;
}): Promise<ShopifyProductRecord> {
  const { groupRows, normalized, processedImagesBySku } = params;
  const primaryRow = groupRows[0];
  const creds = getActiveShopifyCreds();

  if (!creds.isLive) {
    const existing = stateStore
      .getShopifyProducts()
      .find(
        (p) =>
          p.id === primaryRow.shopifyProductId ||
          p.handle === normalized.handle ||
          p.variants.some((v) =>
            groupRows.some((r) => v.sku.toLowerCase() === r.sku.toLowerCase())
          )
      );

    const now = new Date().toISOString();
    const numericId = existing
      ? existing.id.split('/').pop()!
      : String(9002000 + Math.floor(Math.random() * 89999));
    const productId = existing ? existing.id : `gid://shopify/Product/${numericId}`;
    const previewUrl = `${creds.storefrontUrl}/products/${normalized.handle}?preview_key=draft-${numericId}`;

    const allMediaRecords: ShopifyProductRecord['images'] = [];
    let mediaPos = 1;

    const variantRecords = groupRows.map((row, vIdx) => {
      const variantId =
        existing?.variants[vIdx]?.id || `gid://shopify/ProductVariant/${numericId}${vIdx + 1}`;
      const variantTitle =
        [row.option1Value, row.option2Value].filter(Boolean).join(' / ') || 'Default Title';
      const preservedReadOnlyStock = existing?.variants[vIdx]?.inventoryQuantityReadOnly ?? 25;
      const readyImgs = (processedImagesBySku.get(row.sku) || []).filter(
        (i) => i.status === 'processed'
      );
      const variantMediaIds: string[] = [];
      for (const img of readyImgs) {
        const mediaId = `gid://shopify/MediaImage/${numericId}${mediaPos}`;
        img.shopifyMediaId = mediaId;
        img.shopifyCdnUrl = img.publicPreviewUrl;
        img.mediaStatus = 'READY';
        variantMediaIds.push(mediaId);
        allMediaRecords.push({
          id: mediaId,
          position: mediaPos++,
          url: img.publicPreviewUrl,
          altText: img.altText,
          width: img.processedWidth,
          height: img.processedHeight,
          status: 'READY',
        });
      }
      const { variantMetafields } = splitRowMetafields(row);
      if (variantMediaIds.length) {
        variantMetafields.push({
          namespace: 'custom',
          key: 'gallery',
          type: 'list.file_reference',
          value: JSON.stringify(variantMediaIds),
        });
      }
      return {
        id: variantId,
        sku: row.sku,
        title: variantTitle,
        option1Name: row.option1Name,
        option1Value: row.option1Value,
        option2Name: row.option2Name,
        option2Value: row.option2Value,
        price: Number(row.price).toFixed(2),
        compareAtPrice:
          row.compareAtPrice !== null &&
          row.compareAtPrice !== undefined &&
          row.compareAtPrice > 0
            ? Number(row.compareAtPrice).toFixed(2)
            : null,
        barcode: row.barcode || null,
        weight: row.weight,
        weightUnit: row.weightUnit,
        metafields: variantMetafields,
        inventoryQuantityReadOnly: preservedReadOnlyStock,
      };
    });

    const { productMetafields } = splitRowMetafields(primaryRow);
    const record: ShopifyProductRecord = {
      id: productId,
      handle: normalized.handle,
      title: normalized.title,
      descriptionHtml: normalized.descriptionHtml,
      vendor: normalized.vendor,
      productType: normalized.productType,
      templateSuffix: normalized.templateSuffix,
      tags: normalized.tags,
      status: 'DRAFT',
      publishedToOnlineStore: false,
      onlineStoreUrl: null,
      onlineStorePreviewUrl: previewUrl,
      seo: {
        title: normalized.seoTitle,
        description: normalized.seoDescription,
      },
      variants: variantRecords,
      images: allMediaRecords,
      metafields: [
        {
          namespace: 'catalog_ops',
          key: 'brand_sheet',
          type: 'single_line_text_field',
          value: primaryRow.brandName,
        },
        ...productMetafields,
      ],
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    return stateStore.upsertShopifyProduct(record);
  }

  // LIVE SHOPIFY ADMIN GRAPHQL
  // Step 1: Build productOptions using ONLY Color (Option1) — VIP store does not use Size as a variant option
  const opt1Name = groupRows.find((r) => r.option1Value)?.option1Name || 'Color';
  const opt1Values = Array.from(
    new Set(groupRows.map((r) => r.option1Value?.trim()).filter((v): v is string => Boolean(v)))
  );

  const productOptions: Array<{ name: string; values: Array<{ name: string }> }> = [];
  if (opt1Values.length > 0 && (groupRows.length > 1 || opt1Values[0] !== 'Default Title')) {
    productOptions.push({ name: opt1Name, values: opt1Values.map((v) => ({ name: v })) });
  }

  // Step 1A: Create Product Data in DRAFT (no media yet — data first!)
  const productCreateMutation = `
    mutation productCreate($product: ProductCreateInput!) {
      productCreate(product: $product) {
        product {
          id
          handle
          title
          variants(first: 10) {
            edges { node { id } }
          }
        }
        userErrors { field message }
      }
    }
  `;

  const productInput: Record<string, unknown> = {
    title: normalized.title,
    handle: normalized.handle,
    descriptionHtml: normalized.descriptionHtml,
    vendor: normalized.vendor,
    productType: normalized.productType,
    templateSuffix: normalized.templateSuffix || undefined,
    tags: normalized.tags,
    status: 'DRAFT',
    seo: {
      title: normalized.seoTitle,
      description: normalized.seoDescription,
    },
  };
  if (productOptions.length > 0) {
    productInput.productOptions = productOptions;
  }

  const createRes = await shopifyGraphQL<{
    productCreate: {
      product: {
        id: string;
        handle: string;
        title: string;
        variants: { edges: Array<{ node: { id: string } }> };
      } | null;
      userErrors: Array<{ field: string[]; message: string }>;
    };
  }>(productCreateMutation, { product: productInput });

  if (createRes.productCreate.userErrors?.length || !createRes.productCreate.product) {
    throw new Error(
      `Shopify productCreate failed: ${
        createRes.productCreate.userErrors.map((e) => e.message).join('; ') || 'No product returned'
      }`
    );
  }

  const createdProduct = createRes.productCreate.product;
  const defaultVariantId = createdProduct.variants.edges[0]?.node.id;
  const skuToVariantId = new Map<string, string>();

  const buildVariantOptionValues = (row: MasterSheetRow) => {
    const vals: Array<{ optionName: string; name: string }> = [];
    if (productOptions[0] && row.option1Value?.trim()) {
      vals.push({ optionName: productOptions[0].name, name: row.option1Value.trim() });
    }
    return vals;
  };

  // Step 1B: Update first (default) variant
  if (defaultVariantId) {
    skuToVariantId.set(primaryRow.sku, defaultVariantId);
    const variantUpdateMutation = `
      mutation productVariantsBulkUpdate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
        productVariantsBulkUpdate(productId: $productId, variants: $variants) {
          productVariants { id sku price compareAtPrice barcode }
          userErrors { field message }
        }
      }
    `;
    const firstOptVals = buildVariantOptionValues(primaryRow);
    const firstVariantPayload: Record<string, unknown> = {
      id: defaultVariantId,
      price: Number(primaryRow.price).toFixed(2),
      compareAtPrice:
        primaryRow.compareAtPrice && primaryRow.compareAtPrice > 0
          ? Number(primaryRow.compareAtPrice).toFixed(2)
          : null,
      barcode: primaryRow.barcode || undefined,
      inventoryItem: {
        sku: primaryRow.sku,
        ...(primaryRow.weight && primaryRow.weight > 0
          ? { measurement: { weight: { value: primaryRow.weight, unit: 'KILOGRAMS' } } }
          : {}),
      },
    };
    if (firstOptVals.length > 0) {
      firstVariantPayload.optionValues = firstOptVals;
    }

    const variantRes = await shopifyGraphQL<{
      productVariantsBulkUpdate: { userErrors: Array<{ field: string[]; message: string }> };
    }>(variantUpdateMutation, {
      productId: createdProduct.id,
      variants: [firstVariantPayload],
    });
    if (variantRes.productVariantsBulkUpdate.userErrors?.length) {
      throw new Error(
        `Shopify variant update failed: ${variantRes.productVariantsBulkUpdate.userErrors
          .map((e) => e.message)
          .join('; ')}`
      );
    }
  }

  // Step 1C: Create remaining variants if multi-variant group
  if (groupRows.length > 1) {
    const variantCreateMutation = `
      mutation productVariantsBulkCreate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
        productVariantsBulkCreate(productId: $productId, variants: $variants) {
          productVariants { id sku }
          userErrors { field message }
        }
      }
    `;
    const extraVariantsInput = groupRows.slice(1).map((row) => {
      const optVals = buildVariantOptionValues(row);
      return {
        price: Number(row.price).toFixed(2),
        compareAtPrice:
          row.compareAtPrice && row.compareAtPrice > 0
            ? Number(row.compareAtPrice).toFixed(2)
            : null,
        barcode: row.barcode || undefined,
        ...(optVals.length > 0 ? { optionValues: optVals } : {}),
        inventoryItem: {
          sku: row.sku,
          ...(row.weight && row.weight > 0
            ? { measurement: { weight: { value: row.weight, unit: 'KILOGRAMS' } } }
            : {}),
        },
      };
    });
    const extraRes = await shopifyGraphQL<{
      productVariantsBulkCreate: {
        productVariants: Array<{ id: string; sku: string }>;
        userErrors: Array<{ field: string[]; message: string }>;
      };
    }>(variantCreateMutation, {
      productId: createdProduct.id,
      variants: extraVariantsInput,
    });
    if (extraRes.productVariantsBulkCreate.userErrors?.length) {
      throw new Error(
        `Shopify variant creation failed: ${extraRes.productVariantsBulkCreate.userErrors
          .map((e) => e.message)
          .join('; ')}`
      );
    }
    for (const v of extraRes.productVariantsBulkCreate.productVariants || []) {
      if (v.sku) skuToVariantId.set(v.sku, v.id);
    }
  }

  // Step 1D: Upload Product & Variant Metafields
  const { productMetafields } = splitRowMetafields(primaryRow);
  const allMetafieldInputs = productMetafields.map((m) => ({
    ownerId: createdProduct.id,
    ...m,
  }));
  for (const row of groupRows) {
    const vId = skuToVariantId.get(row.sku);
    if (!vId) continue;
    const { variantMetafields } = splitRowMetafields(row);
    for (const m of variantMetafields) {
      allMetafieldInputs.push({ ownerId: vId, ...m });
    }
  }
  await setMetafieldsInBatches(allMetafieldInputs);

  // Step 2: Upload Google Drive / Processed Images AFTER data upload, attach to product & variants, and set custom.gallery
  let anyMediaUploaded = false;
  for (const row of groupRows) {
    const vId = skuToVariantId.get(row.sku);
    const readyImgs = (processedImagesBySku.get(row.sku) || []).filter(
      (i) => i.status === 'processed'
    );
    if (readyImgs.length === 0) continue;

    const staged = await uploadImagesToShopifyStaged(readyImgs);
    if (staged.length === 0) continue;

    const createMediaMutation = `
      mutation productCreateMedia($media: [CreateMediaInput!]!, $productId: ID!) {
        productCreateMedia(media: $media, productId: $productId) {
          media {
            ... on MediaImage { id status }
          }
          mediaUserErrors { field message }
        }
      }
    `;
    const mediaRes = await shopifyGraphQL<{
      productCreateMedia: {
        media: Array<{ id?: string; status?: string }>;
        mediaUserErrors: Array<{ field: string[]; message: string }>;
      };
    }>(createMediaMutation, {
      productId: createdProduct.id,
      media: staged.map((m) => ({
        originalSource: m.resourceUrl,
        alt: m.alt,
        mediaContentType: 'IMAGE',
      })),
    });

    if (mediaRes.productCreateMedia.mediaUserErrors?.length) {
      throw new Error(
        `Shopify productCreateMedia failed: ${mediaRes.productCreateMedia.mediaUserErrors
          .map((e) => e.message)
          .join('; ')}`
      );
    }

    const mediaIds = (mediaRes.productCreateMedia.media || [])
      .map((m) => m.id)
      .filter((id): id is string => Boolean(id));

    if (mediaIds.length > 0) {
      anyMediaUploaded = true;
      if (vId) {
        const appendMutation = `
          mutation productVariantAppendMedia($productId: ID!, $variantMedia: [ProductVariantAppendMediaInput!]!) {
            productVariantAppendMedia(productId: $productId, variantMedia: $variantMedia) {
              userErrors { field message }
            }
          }
        `;
        await shopifyGraphQL(appendMutation, {
          productId: createdProduct.id,
          variantMedia: [{ variantId: vId, mediaIds }],
        });

        await setMetafieldsInBatches([
          {
            ownerId: vId,
            namespace: 'custom',
            key: 'gallery',
            type: 'list.file_reference',
            value: JSON.stringify(mediaIds),
          },
        ]);
      }
    }
  }

  // Step 3: Link Product to matching Custom Collections
  if (primaryRow.collectionHandles?.length) {
    await attachProductToCustomCollections(createdProduct.id, primaryRow.collectionHandles);
  }

  if (anyMediaUploaded) {
    await new Promise((r) => setTimeout(r, 2500));
  }

  const fresh = await getShopifyProductById(createdProduct.id);
  if (!fresh) {
    throw new Error(`Created Shopify product ${createdProduct.id} could not be refetched for QA.`);
  }
  return fresh;
}

export async function createOrUpdateShopifyDraftWithMedia(params: {
  row: MasterSheetRow;
  normalized: NormalizedProductPayload;
  processedImages: ProcessedImageResult[];
}): Promise<ShopifyProductRecord> {
  const map = new Map<string, ProcessedImageResult[]>();
  map.set(params.row.sku, params.processedImages);
  return createOrUpdateShopifyProductGroupDraft({
    groupRows: [params.row],
    normalized: params.normalized,
    processedImagesBySku: map,
  });
}

export async function activateAndPublishShopifyProduct(
  productId: string
): Promise<ShopifyProductRecord> {
  const creds = getActiveShopifyCreds();
  if (!creds.isLive) {
    const existing = stateStore.getShopifyProducts().find((p) => p.id === productId);
    if (!existing) {
      throw new Error(`Simulated Shopify product ${productId} not found.`);
    }
    const liveUrl = `${creds.storefrontUrl}/products/${existing.handle}`;
    const updated: ShopifyProductRecord = {
      ...existing,
      status: 'ACTIVE',
      publishedToOnlineStore: true,
      onlineStoreUrl: liveUrl,
      onlineStorePreviewUrl: liveUrl,
      updatedAt: new Date().toISOString(),
    };
    return stateStore.upsertShopifyProduct(updated);
  }

  const activateMutation = `
    mutation productUpdate($input: ProductInput!) {
      productUpdate(input: $input) {
        product { id status onlineStoreUrl }
        userErrors { field message }
      }
    }
  `;

  const actRes = await shopifyGraphQL<{
    productUpdate: {
      userErrors: Array<{ field: string[]; message: string }>;
    };
  }>(activateMutation, {
    input: {
      id: productId,
      status: 'ACTIVE',
    },
  });

  if (actRes.productUpdate.userErrors?.length) {
    throw new Error(
      `Shopify activation failed: ${actRes.productUpdate.userErrors.map((e) => e.message).join('; ')}`
    );
  }

  const publicationId = await resolveOnlineStorePublicationId();
  const publishMutation = `
    mutation publishablePublish($id: ID!, $input: [PublicationInput!]!) {
      publishablePublish(id: $id, input: $input) {
        userErrors { field message }
      }
    }
  `;
  const pubRes = await shopifyGraphQL<{
    publishablePublish: { userErrors: Array<{ field: string[]; message: string }> };
  }>(publishMutation, {
    id: productId,
    input: [{ publicationId }],
  });

  if (pubRes.publishablePublish.userErrors?.length) {
    throw new Error(
      `Online Store publish failed: ${pubRes.publishablePublish.userErrors
        .map((e) => e.message)
        .join('; ')}`
    );
  }

  const fresh = await getShopifyProductById(productId);
  if (!fresh) {
    throw new Error(`Published product ${productId} could not be fetched.`);
  }
  return fresh;
}

/**
 * Fast-Track Price-Only Update (Automation Status = "Price Update"):
 * Finds existing Shopify product/variant by SKU or Product ID and updates ONLY
 * selling price & compare-at price (MRP) — zero image re-upload, zero content overwrite,
 * and strictly zero Unicommerce inventory mutations.
 */
export async function updateShopifyVariantPricingOnly(row: MasterSheetRow): Promise<{
  product: ShopifyProductRecord;
  oldPrice: string;
  oldCompareAtPrice: string | null;
}> {
  const creds = getActiveShopifyCreds();
  const newPriceStr = Number(row.price).toFixed(2);
  const newCompareStr =
    row.compareAtPrice !== null && row.compareAtPrice !== undefined && row.compareAtPrice > 0
      ? Number(row.compareAtPrice).toFixed(2)
      : null;

  if (!creds.isLive) {
    const products = stateStore.getShopifyProducts();
    const existing = products.find(
      (p) =>
        (row.shopifyProductId && p.id === row.shopifyProductId) ||
        p.variants.some((v) => v.sku.toLowerCase() === row.sku.toLowerCase())
    );
    if (!existing) {
      throw new Error(
        `SKU "${row.sku}" not found in Shopify catalog for Price Update. Change status to "Upload" if this is a new product.`
      );
    }
    const targetVar =
      existing.variants.find((v) => v.sku.toLowerCase() === row.sku.toLowerCase()) ||
      existing.variants[0];
    const oldPrice = targetVar.price;
    const oldCompareAtPrice = targetVar.compareAtPrice;
    targetVar.price = newPriceStr;
    targetVar.compareAtPrice = newCompareStr;
    existing.updatedAt = new Date().toISOString();
    const saved = stateStore.upsertShopifyProduct(existing);
    return { product: saved, oldPrice, oldCompareAtPrice };
  }

  // LIVE SHOPIFY: Lookup variant by SKU
  const findQuery = `
    query findVariantBySku($query: String!) {
      productVariants(first: 5, query: $query) {
        edges {
          node {
            id
            sku
            price
            compareAtPrice
            product { id }
          }
        }
      }
    }
  `;

  const found = await shopifyGraphQL<{
    productVariants: {
      edges: Array<{
        node: {
          id: string;
          sku: string;
          price: string;
          compareAtPrice: string | null;
          product: { id: string };
        };
      }>;
    };
  }>(findQuery, { query: `sku:${row.sku}` });

  const matched = found.productVariants.edges.find(
    (e) => e.node.sku.toLowerCase() === row.sku.toLowerCase()
  )?.node;

  if (!matched) {
    throw new Error(
      `SKU "${row.sku}" was not found on Shopify for Price Update. Use status "Upload" for new products.`
    );
  }

  const updateMutation = `
    mutation productVariantsBulkUpdate($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
      productVariantsBulkUpdate(productId: $productId, variants: $variants) {
        productVariants { id sku price compareAtPrice }
        userErrors { field message }
      }
    }
  `;

  const updateRes = await shopifyGraphQL<{
    productVariantsBulkUpdate: {
      userErrors: Array<{ field: string[]; message: string }>;
    };
  }>(updateMutation, {
    productId: matched.product.id,
    variants: [
      {
        id: matched.id,
        price: newPriceStr,
        compareAtPrice: newCompareStr,
      },
    ],
  });

  if (updateRes.productVariantsBulkUpdate.userErrors?.length) {
    throw new Error(
      `Price update rejected by Shopify: ${updateRes.productVariantsBulkUpdate.userErrors
        .map((e) => e.message)
        .join('; ')}`
    );
  }

  const fresh = await getShopifyProductById(matched.product.id);
  if (!fresh) {
    throw new Error(`Updated product ${matched.product.id} could not be fetched for Price QA.`);
  }
  return {
    product: fresh,
    oldPrice: matched.price,
    oldCompareAtPrice: matched.compareAtPrice,
  };
}

/**
 * Image-Only Upload (Automation Status = "Image Upload"):
 * Finds an existing Shopify product/variant by SKU or Product ID and uploads ONLY images
 * (+ variant custom.gallery metafield) — zero content, variant, price, or inventory changes.
 */
export async function uploadImagesOnlyToExistingShopifyProduct(params: {
  row: MasterSheetRow;
  processedImages: ProcessedImageResult[];
}): Promise<ShopifyProductRecord> {
  const { row, processedImages } = params;
  const creds = getActiveShopifyCreds();
  const readyImages = processedImages.filter((i) => i.status === 'processed');

  if (!creds.isLive) {
    const products = stateStore.getShopifyProducts();
    const existing = products.find(
      (p) =>
        (row.shopifyProductId && p.id === row.shopifyProductId) ||
        p.variants.some((v) => v.sku.toLowerCase() === row.sku.toLowerCase())
    );
    if (!existing) {
      throw new Error(
        `SKU "${row.sku}" not found in Shopify catalog for Image Upload. Use status "Upload" for new products.`
      );
    }
    const numericId = existing.id.split('/').pop()!;
    const startPos = existing.images.length + 1;
    const newMedia = readyImages.map((img, idx) => {
      const mediaId = `gid://shopify/MediaImage/${numericId}${startPos + idx}`;
      img.shopifyMediaId = mediaId;
      img.shopifyCdnUrl = img.publicPreviewUrl;
      img.mediaStatus = 'READY';
      return {
        id: mediaId,
        position: startPos + idx,
        url: img.publicPreviewUrl,
        altText: img.altText,
        width: img.processedWidth,
        height: img.processedHeight,
        status: 'READY' as const,
      };
    });
    existing.images = [...existing.images, ...newMedia];
    existing.updatedAt = new Date().toISOString();
    return stateStore.upsertShopifyProduct(existing);
  }

  // LIVE SHOPIFY: Lookup variant by SKU (or fallback to shopifyProductId)
  let targetProductId = row.shopifyProductId || '';
  let targetVariantId = row.shopifyVariantId || '';

  const findQuery = `
    query findVariantBySku($query: String!) {
      productVariants(first: 10, query: $query) {
        edges {
          node {
            id
            sku
            product { id }
          }
        }
      }
    }
  `;
  const found = await shopifyGraphQL<{
    productVariants: {
      edges: Array<{ node: { id: string; sku: string; product: { id: string } } }>;
    };
  }>(findQuery, { query: `sku:${row.sku}` });

  const matched = found.productVariants.edges.find(
    (e) => e.node.sku.toLowerCase() === row.sku.toLowerCase()
  )?.node;

  if (matched) {
    targetProductId = matched.product.id;
    targetVariantId = matched.id;
  }

  if (!targetProductId) {
    throw new Error(
      `SKU "${row.sku}" was not found on Shopify for Image Upload. Use status "Upload" for new products.`
    );
  }

  if (readyImages.length > 0) {
    const staged = await uploadImagesToShopifyStaged(readyImages);
    if (staged.length > 0) {
      const createMediaMutation = `
        mutation productCreateMedia($media: [CreateMediaInput!]!, $productId: ID!) {
          productCreateMedia(media: $media, productId: $productId) {
            media {
              ... on MediaImage { id status }
            }
            mediaUserErrors { field message }
          }
        }
      `;
      const mediaRes = await shopifyGraphQL<{
        productCreateMedia: {
          media: Array<{ id?: string; status?: string }>;
          mediaUserErrors: Array<{ field: string[]; message: string }>;
        };
      }>(createMediaMutation, {
        productId: targetProductId,
        media: staged.map((m) => ({
          originalSource: m.resourceUrl,
          alt: m.alt,
          mediaContentType: 'IMAGE',
        })),
      });

      if (mediaRes.productCreateMedia.mediaUserErrors?.length) {
        throw new Error(
          `Shopify productCreateMedia failed: ${mediaRes.productCreateMedia.mediaUserErrors
            .map((e) => e.message)
            .join('; ')}`
        );
      }

      const mediaIds = (mediaRes.productCreateMedia.media || [])
        .map((m) => m.id)
        .filter((id): id is string => Boolean(id));

      if (mediaIds.length > 0 && targetVariantId) {
        const appendMutation = `
          mutation productVariantAppendMedia($productId: ID!, $variantMedia: [ProductVariantAppendMediaInput!]!) {
            productVariantAppendMedia(productId: $productId, variantMedia: $variantMedia) {
              userErrors { field message }
            }
          }
        `;
        await shopifyGraphQL(appendMutation, {
          productId: targetProductId,
          variantMedia: [{ variantId: targetVariantId, mediaIds }],
        });

        await setMetafieldsInBatches([
          {
            ownerId: targetVariantId,
            namespace: 'custom',
            key: 'gallery',
            type: 'list.file_reference',
            value: JSON.stringify(mediaIds),
          },
        ]);
      }

      await new Promise((r) => setTimeout(r, 2500));
    }
  }

  const fresh = await getShopifyProductById(targetProductId);
  if (!fresh) {
    throw new Error(`Product ${targetProductId} could not be fetched after Image Upload.`);
  }
  return fresh;
}

function galleryCountOf(metafields: Array<{ namespace: string; key: string; value: string }> | undefined): number {
  const gallery = (metafields || []).find((m) => m.namespace === 'custom' && m.key === 'gallery');
  if (!gallery?.value) return 0;
  try {
    const ids = JSON.parse(gallery.value);
    return Array.isArray(ids) ? ids.length : 0;
  } catch {
    return 0;
  }
}

/**
 * How many images the row's SKU already has on Shopify, so "Image Upload" can be re-run
 * without attaching the same Drive images twice. Counts the variant's custom.gallery; for a
 * single-variant product without a gallery, the product's own images count as the SKU's.
 * Returns 0 when the SKU is not on Shopify (the upload step then reports that).
 */
export async function getExistingSkuImageCount(row: MasterSheetRow): Promise<number> {
  const creds = getActiveShopifyCreds();
  let product: ShopifyProductRecord | null = null;

  if (!creds.isLive) {
    product =
      stateStore
        .getShopifyProducts()
        .find((p) => p.variants.some((v) => v.sku.toLowerCase() === row.sku.toLowerCase())) || null;
  } else {
    const found = await shopifyGraphQL<{
      productVariants: { edges: Array<{ node: { sku: string; product: { id: string } } }> };
    }>(
      `query findVariantBySku($query: String!) {
        productVariants(first: 10, query: $query) { edges { node { sku product { id } } } }
      }`,
      { query: `sku:${row.sku}` }
    );
    const matched = found.productVariants.edges.find(
      (e) => e.node.sku.toLowerCase() === row.sku.toLowerCase()
    )?.node;
    if (matched) product = await getShopifyProductById(matched.product.id);
  }
  if (!product) return 0;

  const variant = product.variants.find((v) => v.sku.toLowerCase() === row.sku.toLowerCase());
  const galleryCount = galleryCountOf(variant?.metafields);
  if (galleryCount > 0) return galleryCount;
  return product.variants.length === 1 ? product.images.length : 0;
}

function plainTextToDescriptionHtml(text: string): string {
  const escape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text
    .split(/\n\s*\n/)
    .map((para) => para.trim())
    .filter(Boolean)
    .map((para) => `<p>${escape(para).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

/**
 * Draft products take their price and title from the Master Sheet: while a product is still DRAFT,
 * set the variant price/MRP to the sheet values, use the sheet title when the Shopify title
 * no longer matches it, and fill an empty description from
 * the sheet. Active products are never touched, and a description already on Shopify is
 * kept. Returns a note per change made (empty when nothing changed).
 */
export async function syncDraftProductFromSheet(
  row: MasterSheetRow,
  product: ShopifyProductRecord
): Promise<string[]> {
  if (product.status !== 'DRAFT') return [];
  const notes: string[] = [];

  const variant = product.variants.find((v) => v.sku.toLowerCase() === row.sku.toLowerCase());
  const sheetPrice = Number(row.price);
  const sheetCompare =
    row.compareAtPrice !== null && row.compareAtPrice !== undefined && row.compareAtPrice > 0
      ? Number(row.compareAtPrice)
      : null;
  const sheetPriceValid =
    Number.isFinite(sheetPrice) &&
    sheetPrice > 0 &&
    !row.rawPriceInvalidNote &&
    (sheetCompare === null || sheetCompare >= sheetPrice);
  const priceDiffers =
    variant &&
    (Math.abs(Number(variant.price) - sheetPrice) > 0.005 ||
      (sheetCompare === null
        ? Boolean(variant.compareAtPrice && Number(variant.compareAtPrice) > 0)
        : Math.abs(Number(variant.compareAtPrice || 0) - sheetCompare) > 0.005));

  if (variant && priceDiffers && sheetPriceValid) {
    const oldPrice = Number(variant.price).toFixed(2);
    await updateShopifyVariantPricingOnly(row);
    notes.push(
      `Draft price set from Master Sheet: ${oldPrice} → ${sheetPrice.toFixed(2)} (MRP ${sheetCompare?.toFixed(2) ?? 'none'}).`
    );
  }

  const contentUpdate: { title?: string; descriptionHtml?: string } = {};

  // A Draft whose title no longer matches the sheet takes the sheet's "Product Name for PDP".
  const sheetTitle = row.title?.trim() || '';
  if (sheetTitle && !compareTitleWithSheet(row, product.title).matches) {
    contentUpdate.title = sheetTitle;
    notes.push(`Draft title set from Master Sheet: "${product.title}" → "${sheetTitle}".`);
  }

  const shopifyDescText = product.descriptionHtml.replace(/<[^>]+>/g, ' ').trim();
  const sheetDesc = row.description?.trim() || '';
  if (!shopifyDescText && sheetDesc) {
    contentUpdate.descriptionHtml = plainTextToDescriptionHtml(sheetDesc);
    notes.push(`Empty Shopify description filled from Master Sheet (${sheetDesc.length} chars).`);
  }

  if (contentUpdate.title !== undefined || contentUpdate.descriptionHtml !== undefined) {
    const creds = getActiveShopifyCreds();
    if (!creds.isLive) {
      const existing = stateStore.getShopifyProducts().find((p) => p.id === product.id);
      if (existing) {
        Object.assign(existing, contentUpdate, { updatedAt: new Date().toISOString() });
        stateStore.upsertShopifyProduct(existing);
      }
    } else {
      const res = await shopifyGraphQL<{
        productUpdate: { userErrors: Array<{ field: string[]; message: string }> };
      }>(
        `mutation productUpdate($input: ProductInput!) {
          productUpdate(input: $input) { product { id } userErrors { field message } }
        }`,
        { input: { id: product.id, ...contentUpdate } }
      );
      if (res.productUpdate.userErrors?.length) {
        throw new Error(
          `Title/description update rejected by Shopify: ${res.productUpdate.userErrors.map((e) => e.message).join('; ')}`
        );
      }
    }
  }

  return notes;
}

