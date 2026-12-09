/** 页面提供语义数据，Topbar 统一处理位置、样式和窄屏排列。 */
export interface BreadcrumbItem {
  name: string;
  href?: string;
  id?: string;
  collapse?: boolean;
}
export type NavigationItem =
  | { name: string; href: string; current?: 'page' | 'location' }
  | { name: string; value: string; pressed?: boolean };
