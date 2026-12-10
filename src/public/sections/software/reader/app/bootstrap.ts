import { Reader } from '@annouimo-web/reader';
import { ReadingSession, type Active } from './session';
import { browseRepository, browseOwner } from '../workspace/repositories';
import { mountGit } from '../git/controller';
import { mountReaderView } from './app-view';
import { mountDialogs } from '../workspace/dialogs';
import { errorMessage } from '../workspace/preferences';
import { loadToken } from '../workspace/credentials';
import type { Node } from '../navigation/model';
import { readingTarget, githubReadingTarget, resolveGithubReadingTarget } from '../workspace/links';

// Reader 不再预设任何仓库。用户可以直接打开公开仓库，关注只是为了方便日后切换。
// 通过链接进入时打开链接指定的内容，否则恢复上次阅读（无需关注）。
// 没有阅读记录时显示空白工作区，等待用户打开仓库，不请求 GitHub。
// 会话保存阅读状态，view 更新界面，git 管理版本，dialogs 负责设置和搜索。
// 所有会改变阅读状态的异步操作都经过 run；完成后统一更新界面和 Git 面板。
export function mountReader(root: HTMLElement, core: Reader) {
  const status=root.querySelector<HTMLElement>('[data-notice]')!;
  const notice=(message:string)=>{status.textContent=message;};
  const session=new ReadingSession(core,notice);
  let operation=0;

  function render(animate=false) {
    if(session.snapshot&&!core.isAccessible(session.snapshot.repository)){session.clearReading();notice('仓库已不再公开 (404)');}
    view.render(animate);
    git.sync();
  }
  function select(node:Node,fragment?:string) {
    session.select(node,fragment);render(true);void session.analyze(()=>render(),true);
  }
  function followPath(path:string,fragment?:string) {
    if(!session.followPath(path,fragment))return false;
    render(true);void session.analyze(()=>render(),true);return true;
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
      if(active()){session.busy=false;render(true);void session.analyze(()=>render());}
    }
  }

  const view=mountReaderView(root,session,{select,followPath,render,closeFile,
    browseRepository:target=>void run(active=>browseRepository(session,target,active)),
    browseOwner:target=>void run(active=>browseOwner(session,target,active)),
  });
  const git=mountGit(root,session,run,()=>render(true),notice);
  const dialogs=mountDialogs(root,session,{run,render,followPath,accessChanged:()=>{
    session.retryAccess();render();void session.analyze(()=>render());
  }});

  // Esc 优先交给弹窗，再关闭 Git 面板、退出全屏或返回目录。
  view.bind({
    settings:dialogs.showSettings, openRepository:dialogs.showOpen, repositoryStatus:dialogs.showStatus, 
    escape:()=>{
      if(dialogs.open||git.close())return;
      if(session.full){session.full=false;render(true);}
      else closeFile();
    },
  });
  // 链接可指定所有者（owner），或仓库（repo）、追踪分支（branch）、完整提交 SHA（commit）和文件路径（path）。
  // 所有者入口沿用所有者切换：优先最近阅读的可见仓库，否则打开首个可见仓库；不自动关注。
  // 链接有误就提示原因，不恢复其他阅读记录。阅读中不改变地址栏，刷新时按原链接重新打开。
  void customElements.whenDefined('ann-select').then(()=>{
    try {
      const query=new URLSearchParams(location.search);
      if(query.has('github')){
        const href=query.get('github')??'',parsed=githubReadingTarget(href);
        if(!parsed||query.getAll('github').length!==1)throw Error('无效的 GitHub 阅读链接');
        void run(async active=>{
          const branches=parsed.refPath?await core.listBranches(parsed.repo):[];
          if(!active())return;
          const target=resolveGithubReadingTarget(href,branches);
          if(!target){location.replace(parsed.url);return;}
          try{await browseRepository(session,target.repo,active,target,undefined,true);}
          catch(error){if(active())location.replace(parsed.url);}
        });return;
      }
      const target=readingTarget(location.search);
      if(target&&'owner' in target)void run(active=>browseOwner(session,target.owner,active));
      else if(target)void run(active=>browseRepository(session,target.repo,active,target));
      else if(session.settings.lastReading)void run(active=>browseRepository(session,session.settings.lastReading!.repo,active));
      else render();
    }catch(error){notice(errorMessage(error));render();}
  });
}

// 正式入口只初始化真实阅读会话；模拟数据由设计预览页面单独加载。
for (const root of document.querySelectorAll<HTMLElement>('[data-reader]:not([data-git-demo])')) {
  mountReader(root, new Reader(undefined,undefined,loadToken()));
}
