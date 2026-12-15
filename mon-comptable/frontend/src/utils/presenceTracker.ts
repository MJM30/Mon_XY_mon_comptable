import { User, UserRole } from '../types';

export interface PresenceMember {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  roleLabel: string;
  initials: string;
  isOnline: boolean;
  isCurrentUser?: boolean;
  currentModule: string;
  lastSeenLabel: string;
  connectedSince?: string;
}

interface StoredPresenceSession {
  userId: number;
  companyId: number;
  name: string;
  email: string;
  role: UserRole;
  currentModule: string;
  lastHeartbeat: number;
  connectedAt: string;
}

const PRESENCE_STORAGE_KEY = 'monxy_live_presence_v1';
const PRESENCE_EVENT = 'monxy_presence_updated';
const ONLINE_TTL_MS = 60_000; // 60s heartbeat window

export const mapPathToModuleLabel = (pathname: string): string => {
  if (pathname === '/' || pathname === '/rapports') return 'Dashboard';
  if (pathname.startsWith('/pos')) return 'Caisse Tactile POS';
  if (pathname.startsWith('/vendeur/depenses')) return 'Dépenses & Sorties Caisse';
  if (pathname.startsWith('/vendeur')) return 'Ventes POS & Catalogue';
  if (pathname.startsWith('/comptabilite/ecritures')) return 'Journal & Écritures (CDF)';
  if (pathname.startsWith('/comptabilite')) return 'Comptabilité SYSCOHADA';
  if (pathname.startsWith('/finance')) return 'Contrôle Financier & Audit';
  if (pathname.startsWith('/analytique')) return 'Comptabilité Analytique';
  if (pathname.startsWith('/assistant-ia')) return 'Assistant IA';
  if (pathname.startsWith('/factures')) return 'Facturation';
  if (pathname.startsWith('/tresorerie')) return 'Trésorerie & Banques';
  if (pathname.startsWith('/admin')) return 'Administration PME';
  return 'Tableau de Bord';
};

export const getRoleShortLabel = (role: UserRole): string => {
  switch (role) {
    case 'ADMIN':
      return 'Administrateur PME';
    case 'ACCOUNTANT':
      return 'Comptable';
    case 'CONTROLLER':
    case 'FINANCE':
      return 'Contrôleur Financier';
    case 'MANAGER':
    case 'SELLER':
    case 'CASHIER':
      return 'Gérant (POS & Caisse)';
    case 'SUPER_ADMIN':
      return 'Super Admin SaaS';
    default:
      return 'Collaborateur';
  }
};

const readStoredSessions = (): StoredPresenceSession[] => {
  try {
    const raw = localStorage.getItem(PRESENCE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: StoredPresenceSession[] = JSON.parse(raw);
    const now = Date.now();
    return parsed.filter((s) => now - s.lastHeartbeat < ONLINE_TTL_MS);
  } catch {
    return [];
  }
};

const writeStoredSessions = (sessions: StoredPresenceSession[]) => {
  try {
    localStorage.setItem(PRESENCE_STORAGE_KEY, JSON.stringify(sessions));
    window.dispatchEvent(new CustomEvent(PRESENCE_EVENT));
  } catch {
    // ignore storage quota errors
  }
};

export const registerUserPresence = (
  companyId: number,
  user: User,
  pathname: string
) => {
  const existing = readStoredSessions();
  const now = Date.now();
  const timeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const prev = existing.find((s) => s.companyId === companyId && s.userId === user.id);

  const updated: StoredPresenceSession[] = [
    ...existing.filter((s) => !(s.companyId === companyId && s.userId === user.id)),
    {
      userId: user.id,
      companyId,
      name: user.name,
      email: user.email,
      role: user.role,
      currentModule: mapPathToModuleLabel(pathname),
      lastHeartbeat: now,
      connectedAt: prev?.connectedAt || timeStr,
    },
  ];
  writeStoredSessions(updated);
};

export const clearUserPresence = (companyId: number, userId: number) => {
  const existing = readStoredSessions();
  const updated = existing.filter((s) => !(s.companyId === companyId && s.userId === userId));
  writeStoredSessions(updated);
};

export const subscribeToPresence = (callback: () => void): (() => void) => {
  const handler = () => callback();
  const storageHandler = (e: StorageEvent) => {
    if (e.key === PRESENCE_STORAGE_KEY) callback();
  };
  window.addEventListener(PRESENCE_EVENT, handler);
  window.addEventListener('storage', storageHandler);
  return () => {
    window.removeEventListener(PRESENCE_EVENT, handler);
    window.removeEventListener('storage', storageHandler);
  };
};

/**
 * Retourne la liste complète des 4 comptes de la PME avec leur statut de présence en temps réel.
 * Les sessions actives dans d'autres onglets du navigateur sont fusionnées en direct.
 */
export const getCompanyPresenceList = (
  companyId: number,
  companyDomain: string,
  currentUser: User | null,
  currentPath: string
): PresenceMember[] => {
  const liveSessions = readStoredSessions().filter((s) => s.companyId === companyId);
  const nowStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  const baseAccounts: {
    id: number;
    name: string;
    email: string;
    role: UserRole;
    defaultOnline: boolean;
    defaultModule: string;
    defaultLastSeen: string;
  }[] = [
    {
      id: 1,
      name: 'Dieudonné Kasongo',
      email: `admin@${companyDomain}`,
      role: 'ADMIN',
      defaultOnline: true,
      defaultModule: 'Dashboard',
      defaultLastSeen: 'En ligne',
    },
    {
      id: 3,
      name: 'Mireille Kabongo',
      email: `compta@${companyDomain}`,
      role: 'ACCOUNTANT',
      defaultOnline: true,
      defaultModule: 'Journal & Écritures (CDF)',
      defaultLastSeen: 'En ligne',
    },
    {
      id: 2,
      name: 'Felly Ilunga',
      email: `gerant@${companyDomain}`,
      role: 'MANAGER',
      defaultOnline: true,
      defaultModule: 'Caisse Tactile POS',
      defaultLastSeen: 'En ligne',
    },
    {
      id: 7,
      name: 'Jean-Paul Mukendi',
      email: `controleur@${companyDomain}`,
      role: 'CONTROLLER',
      defaultOnline: false,
      defaultModule: 'Contrôle Financier',
      defaultLastSeen: 'Vu il y a 12 min',
    },
  ];

  return baseAccounts
    .map((acc) => {
      const isMe = currentUser?.role === acc.role || currentUser?.id === acc.id;
      const liveSession = liveSessions.find((s) => s.role === acc.role || s.userId === acc.id);

      const displayName = isMe && currentUser ? currentUser.name : liveSession?.name || acc.name;
      const initials = displayName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .substring(0, 2)
        .toUpperCase();

      const isOnline = isMe || !!liveSession || acc.defaultOnline;
      const currentModule = isMe
        ? mapPathToModuleLabel(currentPath)
        : liveSession?.currentModule || acc.defaultModule;

      return {
        id: acc.id,
        name: displayName,
        email: isMe && currentUser ? currentUser.email : acc.email,
        role: acc.role,
        roleLabel: getRoleShortLabel(acc.role),
        initials,
        isOnline,
        isCurrentUser: isMe,
        currentModule,
        lastSeenLabel: isOnline ? 'En ligne' : acc.defaultLastSeen,
        connectedSince: isMe ? nowStr : liveSession?.connectedAt || (isOnline ? '08:30' : undefined),
      };
    })
    .sort((a, b) => Number(b.isOnline) - Number(a.isOnline));
};
