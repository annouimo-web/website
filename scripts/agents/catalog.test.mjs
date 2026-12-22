import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function checkCatalog(page, base) {
  const catalog=JSON.parse(await readFile(new URL('../../src/public/sections/catalog.json', import.meta.url),'utf8'));
  for(const [section,projects] of Object.entries(catalog)){
    await page.goto(base+'public/'+section+'/');
    const rows=page.locator('main .entry-list').getByRole('listitem');
    assert.equal(await rows.count(),projects.length,section);
    for(const [index,project] of projects.entries()){
      const row=rows.nth(index);
      assert.equal(await row.locator('.home-entry-name').textContent(),project.name);
      assert.equal(await row.locator('.home-entry-description').textContent(),project.description);
      const repo='https://github.com/'+project.repository;
      const download=repo+(project.release==='all'?'/releases':'/releases/latest');
      const links=section==='software'?[download,download,repo]:[project.path?new URL("public/"+project.path,base).href:repo,...(project.download?[new URL("public/"+project.download,base).href]:[]),repo];
      if (project.download) {
        const link=row.locator('a[download]');
        assert.equal(await link.count(),1,project.name);
        const response=await page.request.get(new URL("public/"+project.download,base).href);
        assert.equal(response.status(),200,project.name);
        assert.ok((await response.body()).length>100000,project.name);
      }
      assert.deepEqual(await row.getByRole('link').evaluateAll(items=>items.map(a=>a.href)),links,project.name);
    }
  }
}
