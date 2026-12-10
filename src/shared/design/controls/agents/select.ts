export interface SelectOption { value: string; label: string; group?: string; }

/** value 与 setOptions 供调用者恢复状态、加载选项；只有用户更改才触发 change。 */
export class AnnSelect extends HTMLElement {
  private listeners?: AbortController;
  private active = 0;
  private search = '';
  private searchAt = 0;
  private get trigger() { return this.querySelector<HTMLButtonElement>('.ann-select-trigger')!; }
  private get menu() { return this.querySelector<HTMLElement>('[role="listbox"]')!; }
  private get label() { return this.querySelector<HTMLElement>('[data-selected]')!; }
  private get options() { return [...this.querySelectorAll<HTMLElement>('[role="option"]')]; }
  get value() { return this.dataset.value ?? ''; }
  set value(value: string) {
    const index = this.options.findIndex(option => option.dataset.value === value);
    this.select(index < 0 ? 0 : index, false);
  }
  setOptions(options: readonly SelectOption[], value = this.value) {
    this.close();
    this.menu.replaceChildren();
    let group:HTMLElement|undefined, groupName:string|undefined;
    options.forEach((option, index) => {
      if(option.group!==groupName){
        groupName=option.group;group=undefined;
        if(groupName){
          group=document.createElement('li');group.setAttribute('role','group');group.setAttribute('aria-label',groupName);group.className='ann-select-group';
          const title=document.createElement('div');title.className='ann-select-group-title';title.textContent=groupName;title.setAttribute('aria-hidden','true');group.append(title);this.menu.append(group);
        }
      }
      const item = document.createElement(group?'div':'li');
      item.id = this.id + '-option-' + index;
      item.setAttribute('role','option');
      item.dataset.value = option.value;
      const check = document.createElement('span');
      check.className = 'ann-select-check';
      check.setAttribute('aria-hidden','true');
      check.textContent = '✓';
      const label = document.createElement('span');
      label.textContent = option.label;
      item.append(check,label);
      (group??this.menu).append(item);
    });
    this.value = value;
  }
  private get opened() { return !this.menu.hidden; }
  private highlight(index: number) {
    const options = this.options;
    if (!options.length) return;
    this.active = (index + options.length) % options.length;
    options.forEach((option,i) => option.toggleAttribute('data-active',i === this.active));
    const item = options[this.active];
    this.trigger.setAttribute('aria-activedescendant',item.id);
    const offset=item.getBoundingClientRect().top-this.menu.getBoundingClientRect().top+this.menu.scrollTop;
    if (offset < this.menu.scrollTop) this.menu.scrollTop = offset;
    else if (offset + item.offsetHeight > this.menu.scrollTop + this.menu.clientHeight)
      this.menu.scrollTop = offset + item.offsetHeight - this.menu.clientHeight;
  }
  /** Anchor to the leading edge, then constrain both axes to the visible viewport. */
  private positionMenu() {
    if (!this.opened) return;
    const menu=this.menu, field=this.trigger.parentElement!;
    const rect=field.getBoundingClientRect();
    const viewport=document.documentElement.clientWidth, height=document.documentElement.clientHeight;
    const margin=8, gap=4;
    // 在滚动 dialog 中也不能让绝对定位菜单被弹窗边缘裁切。
    const dialog=this.closest('dialog');
    const bounds=dialog?.getBoundingClientRect();
    const leftEdge=Math.max(margin,(bounds?.left??0)+margin);
    const rightEdge=Math.min(viewport-margin,(bounds?.right??viewport)-margin);
    const topEdge=Math.max(margin,(bounds?.top??0)+margin);
    const bottomEdge=Math.min(height-margin,(bounds?.bottom??height)-margin);
    menu.style.left='0px'; menu.style.right='auto';
    menu.style.top='calc(100% + 4px)'; menu.style.bottom='auto';
    menu.style.maxWidth=Math.max(0,Math.min(24*parseFloat(getComputedStyle(document.documentElement).fontSize),rightEdge-leftEdge))+'px';
    menu.style.minWidth=Math.min(rect.width,Math.max(0,rightEdge-leftEdge))+'px';
    menu.style.maxHeight='16rem';
    const width=menu.getBoundingClientRect().width;
    const left=Math.max(leftEdge,Math.min(rect.left,rightEdge-width));
    menu.style.left=(left-rect.left)+'px';
    const below=bottomEdge-rect.bottom-gap, above=rect.top-gap-topEdge;
    const up=below<menu.getBoundingClientRect().height && above>below;
    if(up){menu.style.top='auto';menu.style.bottom='calc(100% + 4px)'}
    menu.style.maxHeight=Math.max(0,Math.min(up?above:below,16*parseFloat(getComputedStyle(document.documentElement).fontSize)))+'px';
  }
  private open(index = Math.max(0,this.options.findIndex(o=>o.dataset.value === this.value))) {
    if (!this.options.length) return;
    this.menu.hidden = false;
    this.trigger.setAttribute('aria-expanded','true');
    this.positionMenu();
    this.highlight(index);
  }
  private close() {
    this.menu.hidden = true;
    this.trigger.setAttribute('aria-expanded','false');
    this.trigger.removeAttribute('aria-activedescendant');
    this.options.forEach(option=>option.removeAttribute('data-active'));
    this.search = '';
  }
  private select(index: number, user: boolean) {
    const options = this.options;
    const item = options[index];
    const previous = this.value;
    options.forEach((option,i)=>option.setAttribute('aria-selected',String(i===index)));
    this.dataset.value = item?.dataset.value ?? '';
    this.label.textContent = item?.lastElementChild?.textContent ?? '';
    this.trigger.disabled = !item;
    this.close();
    if (user) {
      this.trigger.focus({preventScroll:true});
      if (previous !== this.value) this.dispatchEvent(new Event('change',{bubbles:true}));
    }
  }
  connectedCallback() {
    if (this.listeners) return;
    this.listeners = new AbortController();
    const signal = this.listeners.signal;
    window.addEventListener('resize',()=>this.positionMenu(),{signal});
    window.addEventListener('scroll',event=>{if(event.target!==this.menu)this.positionMenu()},{signal,capture:true,passive:true});
    this.value = this.value;
    const optionIndex = (target: EventTarget | null) => {
      const item = target instanceof Element ? target.closest<HTMLElement>('[role="option"]') : null;
      return item ? this.options.indexOf(item) : -1;
    };
    this.trigger.addEventListener('click',()=>this.opened ? this.close() : this.open(),{signal});
    this.trigger.addEventListener('keydown',event=>{
      switch(event.key) {
        case 'ArrowDown': case 'ArrowUp':
          event.preventDefault();
          if (!this.opened) this.open();
          else this.highlight(this.active + (event.key==='ArrowDown' ? 1 : -1));
          return;
        case 'Home': case 'End':
          event.preventDefault();
          if (!this.opened) this.open();
          this.highlight(event.key==='Home' ? 0 : this.options.length-1);
          return;
        case 'Enter': case ' ':
          event.preventDefault();
          if (this.opened) this.select(this.active,true); else this.open();
          return;
        case 'Escape':
          if (this.opened) { event.preventDefault(); event.stopPropagation(); this.close(); }
          return;
        case 'Tab': this.close(); return;
      }
      if (event.key.length===1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        const now = Date.now();
        this.search = now-this.searchAt>700 ? event.key : this.search+event.key;
        this.searchAt=now;
        const index=this.options.findIndex(option=>(option.lastElementChild?.textContent??'').trim().toLocaleLowerCase().startsWith(this.search.toLocaleLowerCase()));
        if(index>=0) { if(!this.opened) this.open(index); else this.highlight(index); }
      }
    },{signal});
    this.menu.addEventListener('pointermove',event=>{
      const index=optionIndex(event.target);
      if(event.pointerType==='mouse' && index>=0 && index!==this.active) this.highlight(index);
    },{signal});
    this.menu.addEventListener('click',event=>{
      const index=optionIndex(event.target);
      if(index>=0) this.select(index,true);
    },{signal});
    this.addEventListener('focusout',event=>{
      if(!this.contains(event.relatedTarget as Node | null)) this.close();
    },{signal});
    document.addEventListener('pointerdown',event=>{
      if(!this.contains(event.target as Node)) this.close();
    },{signal});
    this.menu.addEventListener('pointerdown',event=>{
      if(event.pointerType==='mouse') event.preventDefault();
    },{signal});
  }
  disconnectedCallback() { this.listeners?.abort(); this.listeners=undefined; }
}
if (!customElements.get('ann-select')) customElements.define('ann-select',AnnSelect);
