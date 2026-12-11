import type { SvgIconComponent } from '@mui/icons-material';
import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import AssessmentOutlined from '@mui/icons-material/AssessmentOutlined';
import AssignmentReturnOutlined from '@mui/icons-material/AssignmentReturnOutlined';
import BadgeOutlined from '@mui/icons-material/BadgeOutlined';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import CategoryOutlined from '@mui/icons-material/CategoryOutlined';
import CompareArrowsOutlined from '@mui/icons-material/CompareArrowsOutlined';
import ContactsOutlined from '@mui/icons-material/ContactsOutlined';
import CurrencyExchangeOutlined from '@mui/icons-material/CurrencyExchangeOutlined';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import GroupOutlined from '@mui/icons-material/GroupOutlined';
import HandshakeOutlined from '@mui/icons-material/HandshakeOutlined';
import HistoryOutlined from '@mui/icons-material/HistoryOutlined';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import PercentOutlined from '@mui/icons-material/PercentOutlined';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import PrecisionManufacturingOutlined from '@mui/icons-material/PrecisionManufacturingOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import SellOutlined from '@mui/icons-material/SellOutlined';
import SwapHorizOutlined from '@mui/icons-material/SwapHorizOutlined';
import VerifiedOutlined from '@mui/icons-material/VerifiedOutlined';
import { defineMessages, type MessageDescriptor } from 'react-intl';

import type { Permission } from '../auth/permissions';

export interface NavItem {
  label: MessageDescriptor;
  to: string;
  icon: SvgIconComponent;
  /**
   * Hidden from anyone without it, or without any of several: Returns
   * shows to whoever may see either of its tabs (ADR-098, S4a). The
   * server's guard is the real check.
   */
  permission?: Permission | readonly Permission[];
}

/** Whether the reader may open the page: no permission, or any it names. */
export function mayOpen(
  item: Pick<NavItem, 'permission'>,
  can: (permission: Permission) => boolean,
): boolean {
  const { permission } = item;
  if (!permission) return true;
  return typeof permission === 'string'
    ? can(permission)
    : permission.some((each) => can(each));
}

export interface NavGroup {
  /** Names the group's landmark; shown as a heading except on the first. */
  label: MessageDescriptor;
  items: NavItem[];
}

/**
 * The ids are older than the rail: `layout.menu.*` were the account menu's
 * entries before ADR-055 moved them here. Kept, so no translation is lost
 * to a rename.
 */
const labels = defineMessages({
  main: { id: 'layout.mainNavigation', defaultMessage: 'Main' },
  records: { id: 'layout.group.records', defaultMessage: 'Records' },
  settings: { id: 'layout.group.settings', defaultMessage: 'Settings' },
  home: { id: 'layout.nav.home', defaultMessage: 'Home' },
  inventory: { id: 'layout.nav.inventory', defaultMessage: 'Inventory' },
  movements: { id: 'layout.nav.movements', defaultMessage: 'Movements' },
  orders: { id: 'layout.nav.orders', defaultMessage: 'Orders' },
  invoices: { id: 'layout.nav.invoices', defaultMessage: 'Invoices' },
  returns: { id: 'layout.nav.returns', defaultMessage: 'Returns' },
  lentAndBorrowed: {
    id: 'layout.nav.lentAndBorrowed',
    defaultMessage: 'Lent and borrowed',
  },
  production: { id: 'layout.nav.production', defaultMessage: 'Production' },
  people: { id: 'layout.nav.people', defaultMessage: 'People' },
  licences: { id: 'layout.nav.licences', defaultMessage: 'Licences' },
  products: { id: 'layout.nav.products', defaultMessage: 'Items' },
  partners: { id: 'layout.nav.partners', defaultMessage: 'Partners' },
  locations: { id: 'layout.nav.locations', defaultMessage: 'Locations' },
  trace: { id: 'layout.nav.trace', defaultMessage: 'Trace a lot' },
  stockValue: { id: 'layout.menu.stockValue', defaultMessage: 'Stock value' },
  auditLog: { id: 'layout.menu.auditLog', defaultMessage: 'Audit log' },
  organization: {
    id: 'layout.menu.organization',
    defaultMessage: 'Organization',
  },
  members: { id: 'layout.menu.members', defaultMessage: 'Members' },
  roles: { id: 'layout.menu.roles', defaultMessage: 'Roles' },
  taxCodes: { id: 'layout.menu.taxCodes', defaultMessage: 'Tax codes' },
  exchangeRates: {
    id: 'layout.menu.exchangeRates',
    defaultMessage: 'Exchange rates',
  },
  priceLists: { id: 'layout.menu.priceLists', defaultMessage: 'Price lists' },
  account: { id: 'layout.menu.account', defaultMessage: 'Your account' },
});

/** The pages' names, which Help's list of guides uses too (ADR-079). */
export { labels as NAV_LABELS };

/**
 * Every destination, in three groups (ADR-055): the work, in the order it
 * happens; the records that work is done with, and the places to look
 * something up; and the settings, visited when something needs changing.
 *
 * The same groups in the rail and in the drawer, so narrowing the window
 * moves the links and never hides one.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: labels.main,
    items: [
      // Home first (ADR-058): what needs attention, for everyone.
      {
        label: labels.home,
        to: '/',
        icon: HomeOutlined,
      },
      {
        label: labels.inventory,
        to: '/inventory',
        icon: Inventory2Outlined,
        permission: 'stock.view',
      },
      {
        label: labels.movements,
        to: '/movements',
        icon: SwapHorizOutlined,
        permission: 'stock.view',
      },
      {
        label: labels.orders,
        to: '/orders',
        icon: ReceiptLongOutlined,
        permission: 'orders.view',
      },
      {
        label: labels.invoices,
        to: '/invoices',
        icon: DescriptionOutlined,
        permission: 'invoices.view',
      },
      {
        // From customers, the authorizations, and To suppliers (ADR-098):
        // each tab by its own permission.
        label: labels.returns,
        to: '/return-authorizations',
        icon: AssignmentReturnOutlined,
        permission: ['return_authorizations.view', 'orders.view'],
      },
      // Goods with another party and theirs with us, after Returns
      // (ADR-099, R8; v2's first board): read by whoever sees stock.
      {
        label: labels.lentAndBorrowed,
        to: '/lent-records',
        icon: CompareArrowsOutlined,
        permission: 'stock.view',
      },
      {
        label: labels.production,
        to: '/production',
        icon: PrecisionManufacturingOutlined,
        permission: 'production.view',
      },
      // The organization's people, for every member (ADR-063).
      {
        label: labels.people,
        to: '/people',
        icon: ContactsOutlined,
        permission: 'users.view',
      },
    ],
  },
  {
    label: labels.records,
    items: [
      // A record work is done under, which Home's Licences tile opens
      // (ADR-091, #460): before Products, as the canvas draws it.
      {
        label: labels.licences,
        to: '/licences',
        icon: VerifiedOutlined,
        permission: 'product_licences.view',
      },
      {
        label: labels.products,
        to: '/items',
        icon: CategoryOutlined,
        permission: 'products.view',
      },
      {
        label: labels.partners,
        to: '/partners',
        icon: HandshakeOutlined,
        permission: 'partners.view',
      },
      {
        label: labels.locations,
        to: '/locations',
        icon: PlaceOutlined,
        permission: 'locations.view',
      },
      // Its own entry rather than a button on Inventory: a recall is the
      // most important search in the app, and it starts from a code.
      {
        label: labels.trace,
        to: '/lots',
        icon: AccountTreeOutlined,
        permission: 'stock.view',
      },
      {
        label: labels.stockValue,
        to: '/costs',
        icon: AssessmentOutlined,
        permission: 'costs.view',
      },
      {
        label: labels.auditLog,
        to: '/audit',
        icon: HistoryOutlined,
        permission: 'audit.view',
      },
    ],
  },
  {
    label: labels.settings,
    items: [
      {
        label: labels.organization,
        to: '/settings/organization',
        icon: BusinessOutlined,
        permission: 'organizations.view',
      },
      // users.view and roles.view, which every role holds (ADR-080), so
      // both leave the menu with the organization (#169).
      {
        label: labels.members,
        to: '/members',
        icon: GroupOutlined,
        permission: 'users.view',
      },
      {
        label: labels.roles,
        to: '/settings/roles',
        icon: BadgeOutlined,
        permission: 'roles.view',
      },
      {
        label: labels.taxCodes,
        to: '/settings/tax-codes',
        icon: PercentOutlined,
        permission: 'tax_codes.view',
      },
      {
        label: labels.exchangeRates,
        to: '/settings/exchange-rates',
        icon: CurrencyExchangeOutlined,
        permission: 'costs.view',
      },
      {
        label: labels.priceLists,
        to: '/settings/price-lists',
        icon: SellOutlined,
        permission: 'price_lists.view',
      },
      // Items' categories (ADR-092) open from Items' category filter,
      // Manage categories, not from here: at 1440 × 900 an eighth link
      // would sit under the foot when it takes two lines (ADR-082, #513).
    ],
  },
];

/**
 * The person's own things, behind the account button at every width: not
 * places in the organization's work, so not in the rail. Your devices is
 * reached from Your account, and from the sign-in emails (ADR-091).
 */
export const ACCOUNT_ITEMS: Pick<NavItem, 'label' | 'to'>[] = [
  { label: labels.account, to: '/account' },
];

/**
 * Exact or a child path, not a bare prefix: "/items".startsWith would also
 * light up a future "/items-archive", and a highlighted wrong tab is worse
 * than none.
 */
export function isActive(pathname: string, to: string): boolean {
  return pathname === to || pathname.startsWith(`${to}/`);
}
