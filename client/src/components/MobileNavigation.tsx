import type { ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from '@ui-sdk/react/drawer';

export default function MobileNavigation({
  navigation,
  drawerOpen,
  setDrawerOpen,
}: {
  navigation: ReactNode;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
}) {
  return (
    <Drawer side="left" open={drawerOpen} onOpenChange={setDrawerOpen}>
      <DrawerTrigger aria-label="Open navigation" className="mobile-toggle">
        <Menu size={20} />
      </DrawerTrigger>
      <DrawerBackdrop />
      <DrawerContent className="nav-drawer">
        <DrawerTitle className="sr-only">Workspace navigation</DrawerTitle>
        <DrawerClose className="drawer-close" aria-label="Close navigation">
          <X size={18} />
        </DrawerClose>
        {navigation}
      </DrawerContent>
    </Drawer>
  );
}
