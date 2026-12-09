import { sitePath } from '../index';
import { categories, categoryHref, writing, type Category } from './index';
import type { BreadcrumbItem, NavigationItem } from '../../../shared/design/layout/navigation';

export function writingNavigation(category?: Category, articleTitle?: string) {
  const breadcrumb: BreadcrumbItem[] = [{name:'Annouimo',href:sitePath()},writing];
  if(articleTitle) breadcrumb.push({name:articleTitle,collapse:true});
  const navigation: NavigationItem[] = Object.entries(categories).map(([key,name])=>({
    name, href:categoryHref(key as Category), current:key===category?(articleTitle?'location':'page'):undefined,
  }));
  return {breadcrumb,navigation};
}
