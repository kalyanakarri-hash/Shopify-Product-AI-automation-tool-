export type ExportEntity = 'products' | 'variants' | 'collections' | 'images' | 'metafields';

export interface ColumnDef {
  key: string;
  label: string;
  enriched?: boolean;
  matrixifyCore?: boolean;
}

export const EXPORT_COLUMNS: Record<ExportEntity, ColumnDef[]> = {
  products: [
    { key: 'id', label: 'ID', matrixifyCore: true },
    { key: 'handle', label: 'Handle', matrixifyCore: true },
    { key: 'command', label: 'Command', matrixifyCore: true },
    { key: 'title', label: 'Title', matrixifyCore: true },
    { key: 'bodyHtml', label: 'Body HTML', matrixifyCore: true },
    { key: 'vendor', label: 'Vendor', matrixifyCore: true },
    { key: 'productType', label: 'Type', matrixifyCore: true },
    { key: 'tags', label: 'Tags', matrixifyCore: true },
    { key: 'activeDraftStatus', label: 'Status (Active/Draft)', enriched: true, matrixifyCore: true },
    { key: 'published', label: 'Published', matrixifyCore: true },
    { key: 'publishStatus', label: 'Publish Status', enriched: true },
    { key: 'variantId', label: 'Variant ID', matrixifyCore: true },
    { key: 'variantSku', label: 'Variant SKU', matrixifyCore: true },
    { key: 'option1Name', label: 'Option1 Name', matrixifyCore: true },
    { key: 'option1Value', label: 'Option1 Value', matrixifyCore: true },
    { key: 'option2Name', label: 'Option2 Name', matrixifyCore: true },
    { key: 'option2Value', label: 'Option2 Value', matrixifyCore: true },
    { key: 'price', label: 'Variant Price', matrixifyCore: true },
    { key: 'compareAtPrice', label: 'Variant Compare At Price', matrixifyCore: true },
    { key: 'discountPercent', label: 'Discount %', enriched: true },
    { key: 'stockAvailable', label: 'Stock Available (Read-Only)', enriched: true },
    { key: 'barcode', label: 'Variant Barcode', matrixifyCore: true },
    { key: 'weight', label: 'Variant Weight', matrixifyCore: true },
    { key: 'weightUnit', label: 'Variant Weight Unit', matrixifyCore: true },
    { key: 'seoTitle', label: 'SEO Title', matrixifyCore: true },
    { key: 'seoDescription', label: 'SEO Description', matrixifyCore: true },
    { key: 'imageSrc', label: 'Image Src', enriched: true, matrixifyCore: true },
    { key: 'imagePosition', label: 'Image Position', matrixifyCore: true },
    { key: 'imageAltText', label: 'Image Alt Text', matrixifyCore: true },
    { key: 'imageCount', label: 'Image Count', enriched: true },
    { key: 'missingMediaFlag', label: 'Media Health Flag', enriched: true },
    { key: 'metafieldsJson', label: 'Metafields (JSON)', enriched: true },
    { key: 'productUrl', label: 'Product URL', enriched: true },
    { key: 'updatedAt', label: 'Updated At' },
  ],
  variants: [
    { key: 'variantId', label: 'Variant ID' },
    { key: 'sku', label: 'SKU' },
    { key: 'productTitle', label: 'Product Title' },
    { key: 'handle', label: 'Handle' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'variantTitle', label: 'Variant Title' },
    { key: 'price', label: 'Selling Price' },
    { key: 'compareAtPrice', label: 'Compare At Price' },
    { key: 'discountPercent', label: 'Discount %', enriched: true },
    { key: 'pricingAlert', label: 'Pricing Audit Flag', enriched: true },
    { key: 'barcode', label: 'Barcode' },
    { key: 'weight', label: 'Weight' },
    { key: 'stockAvailable', label: 'Stock Available (Read-Only)', enriched: true },
    { key: 'activeDraftStatus', label: 'Active / Draft Status', enriched: true },
  ],
  collections: [
    { key: 'collectionId', label: 'Collection ID' },
    { key: 'title', label: 'Title' },
    { key: 'handle', label: 'Handle' },
    { key: 'collectionType', label: 'Collection Type (Smart/Manual)' },
    { key: 'ruleConditions', label: 'Rule Conditions' },
    { key: 'productCount', label: 'Product Count', enriched: true },
    { key: 'publishStatus', label: 'Publish Status', enriched: true },
  ],
  images: [
    { key: 'productSku', label: 'Product SKU' },
    { key: 'title', label: 'Product Title' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'handle', label: 'Handle' },
    { key: 'imagePosition', label: 'Image Position' },
    { key: 'cdnImageUrl', label: 'CDN Image URL', enriched: true },
    { key: 'altText', label: 'Alt Text' },
    { key: 'resolutionDimensions', label: 'Resolution / Dimensions', enriched: true },
    { key: 'aspectRatio', label: 'Aspect Ratio', enriched: true },
    { key: 'missingMediaFlag', label: 'Missing / SEO Media Flag', enriched: true },
  ],
  metafields: [
    { key: 'productId', label: 'Product ID' },
    { key: 'sku', label: 'Primary SKU' },
    { key: 'handle', label: 'Handle' },
    { key: 'title', label: 'Product Title' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'namespace', label: 'Metafield Namespace' },
    { key: 'key', label: 'Metafield Key' },
    { key: 'type', label: 'Value Type' },
    { key: 'value', label: 'Value' },
  ],
};

export const PAGE_SIZES = [25, 50, 100];

export function validColumns(entity: ExportEntity, keys: unknown): keys is string[] {
  return Array.isArray(keys) && keys.length > 0 &&
    keys.every(key => EXPORT_COLUMNS[entity].some(column => column.key === key));
}
