import { Reader } from '@annouimo-web/reader';
import { ReadingSession, type Active } from './session';
import { browseRepository, browseOwner } from './repositories';
import { mountGit } from './git/git';
import { mountReaderView } from './view';
import { mountDialogs } from './dialogs';
import { errorMessage } from './preferences';
import type { Node } from './navigation/model';

// 会话保存阅读状态，view 更新界面，git 管理版本，dialogs 负责设置和搜索。
// 所有会改变阅读状态的异步操作都经过 run；完成后统一更新界面和 Git 面板。
export function mountReader(root: HTMLElement, core: Reader) {
  const status=root.querySelector<HTMLElement>('[data-notice]')!;
  const notice=(message:string)=>{status.textContent=message;};
  const session=new ReadingSession(core,notice);
  let operation=0;

  function render(animate=false) {
    view.render(animate);
    git.sync();
  }
  function select(node:Node,fragment?:string) {
    session.select(node,fragment);render(true);
  }
  function followPath(path:string,fragment?:string) {
    if(!session.followPath(path,fragment))return false;
    render(true);return true;
  }
  function closeFile() {
    if(session.current?.kind==='file'){
      const parent=session.path.at(-2);
      if(parent)select(parent);
    }else if(session.difference){session.difference=undefined;render(true);}
  }

  // 连续操作时只接受最后一次请求的结果，不主动取消已发出的请求。
  // 网络等临时错误不影响已经打开的版本；确认失去访问权限后清空阅读内容。
  async function run(work:(active:Active)=>Promise<void>) {
    const token=++operation, active=()=>token===operation;
    session.busy=true;notice('正在读取…');render();
    try {
      await work(active);
      if(active()&&session.snapshot)await git.load(active);
      if(active()&&status.textContent==='正在读取…')notice('');
    }catch(error){
      if(active()){
        if(session.snapshot&&!session.core.isAccessible(session.snapshot.repository))session.clearReading();
        notice(errorMessage(error));
      }
    }finally{
      if(active()){session.busy=false;render(true);}
    }
  }

  const view=mountReaderView(root,session,{select,followPath,render,closeFile,
    browseRepository:target=>void run(active=>browseRepository(session,target,active)),
    browseOwner:target=>void run(active=>browseOwner(session,target,active)),
  });
  const git=mountGit(root,session,run,()=>render(true),notice);
  const dialogs=mountDialogs(root,session,{run,render,followPath});

  // Esc 优先交给弹窗，再关闭 Git 面板、退出全屏或返回目录。
  view.bind({
    settings:dialogs.showSettings, search:dialogs.showSearch, endComparison:git.endComparison,
    escape:()=>{
      if(dialogs.open||git.close())return;
      if(session.full){session.full=false;render(true);}
      else closeFile();
    },
  });
  // 待实现设计：启动顺序为 URL 指定目标 > 本地最近阅读 > 空工作区。
  // URL 使用当前静态页面的查询参数 repo、branch、commit、path；后三者必须依附 repo。
  // repo 接受 owner/repository，commit 只接受完整 SHA；用 URLSearchParams 解码并校验，拒绝非法或重复的已知参数。
  // 无参数的通用入口恢复上次阅读，即使该所有者未关注；无记录时不发出仓库请求。
  // 有明确访问参数时不以本地历史覆盖目标，参数错误也不偷偷恢复上次阅读。
  // 手动打开仓库与 URL 打开复用同一入口，异步操作仍经过 run，旧请求不得覆盖新会话。
  // URL 只决定首次打开的对象，阅读中不实时同步、不写浏览器历史；
  // 刷新带参数的地址重新打开该链接，无参数的地址恢复最近阅读。复制链接按当前快照生成，不修改地址栏。
  void customElements.whenDefined('ann-select').then(()=>
    session.owner?run(active=>browseOwner(session,session.owner,active)):render());
}

// 正式入口只初始化真实阅读会话；模拟数据由设计预览页面单独加载。
for (const root of document.querySelectorAll<HTMLElement>('[data-reader]:not([data-git-demo])')) {
  mountReader(root, new Reader());
}
