import { SECTOR_CATALOG_ITEMS } from '../data/multiTenantMockData';
import { BusinessSector, SectorCatalogItem } from '../types';

export interface ManagedCatalogItem extends SectorCatalogItem {
  imageUrl?: string;
  description?: string;
}

const CATALOG_STORAGE_KEY = 'monxy_managed_catalog_v1';
const CATALOG_EVENT = 'monxy_catalog_updated';

const readAllStoredCatalog = (): ManagedCatalogItem[] => {
  try {
    const raw = localStorage.getItem(CATALOG_STORAGE_KEY);
    if (raw) {
      const parsed: ManagedCatalogItem[] = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // fallback
  }
  return SECTOR_CATALOG_ITEMS.map((item) => ({
    ...item,
    description:
      item.ingredientsSummary ||
      (item.isService
        ? `Prestation professionnelle (${item.category}).`
        : `Article disponible en stock — ${item.category}.`),
  }));
};

const writeAllStoredCatalog = (items: ManagedCatalogItem[]) => {
  try {
    localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(CATALOG_EVENT));
  } catch {
    alert(
      "L'espace de stockage local est plein. Essayez une image plus légère (moins de 1 Mo)."
    );
  }
};

export const getCompanyCatalog = (
  companyId: number,
  businessSector: BusinessSector
): ManagedCatalogItem[] => {
  const all = readAllStoredCatalog();
  const matched = all.filter(
    (item) => item.companyId === companyId || item.sector === businessSector
  );
  return matched.length > 0 ? matched : all.filter((i) => i.companyId === 1);
};

export const saveCatalogItem = (item: ManagedCatalogItem): ManagedCatalogItem[] => {
  const all = readAllStoredCatalog();
  const exists = all.some((i) => i.id === item.id);
  const updated = exists
    ? all.map((i) => (i.id === item.id ? item : i))
    : [item, ...all];
  writeAllStoredCatalog(updated);
  return updated;
};

export const deleteCatalogItem = (itemId: number): ManagedCatalogItem[] => {
  const all = readAllStoredCatalog();
  const updated = all.filter((i) => i.id !== itemId);
  writeAllStoredCatalog(updated);
  return updated;
};

export const subscribeToCatalogUpdates = (callback: () => void): (() => void) => {
  const handler = () => callback();
  window.addEventListener(CATALOG_EVENT, handler);
  return () => window.removeEventListener(CATALOG_EVENT, handler);
};
