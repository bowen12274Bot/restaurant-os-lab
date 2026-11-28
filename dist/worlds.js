const sceneWorlds=['restaurant','buffet','fastfood','factory','warehouse','irrigation'];
function selectWorld(world){
 if(!sceneWorlds.includes(world))world='restaurant';
 // Stop playback, retaining each scenario's selected rule and progress.
 stop();stopBuffet();stopFastFood();stopFactory();
 if(window.stopResourcePlayback)window.stopResourcePlayback();
 transferAnimations.forEach(a=>{a.animation.cancel();a.node.remove();a.target.classList.remove('receiving-guests')});transferAnimations=[];
 for(const name of sceneWorlds){const active=name===world,tab=document.getElementById(name+'Tab');document.getElementById(name+'Panel').hidden=!active;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;}
 document.getElementById('sceneEdition').textContent={restaurant:'餐飲情境 01 ／ 餐廳候位',buffet:'餐飲情境 02 ／ 自助餐',fastfood:'餐飲情境 03 ／ 速食備餐',factory:'餐飲情境 04 ／ 叉燒加工廠',warehouse:'餐飲情境 05 ／ 食材儲位',irrigation:'餐飲情境 06 ／ 農田灌溉'}[world];
 if(window.fitScenes)window.fitScenes.forEach(fit=>fit());
}
function navigateWorld(world){window.history.replaceState(null,'','#'+world);selectWorld(world);}
for(const name of sceneWorlds){
 const tab=document.getElementById(name+'Tab');
 tab.onclick=()=>navigateWorld(name);
 tab.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?sceneWorlds[0]:e.key==='End'?sceneWorlds.at(-1):sceneWorlds[(sceneWorlds.indexOf(name)+(e.key==='ArrowRight'?1:-1)+sceneWorlds.length)%sceneWorlds.length];navigateWorld(next);document.getElementById(next+'Tab').focus();}};
}
window.addEventListener('hashchange',()=>selectWorld(window.location.hash.slice(1)));
selectWorld(window.location.hash.slice(1));

