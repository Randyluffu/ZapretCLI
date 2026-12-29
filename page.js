(async () => {
  'use strict';
  let fragment=location.hash.slice(1);
  if(location.hash) history.replaceState(null,'',location.pathname);
  const el=id=>document.getElementById(id);
  const title=el('title'), status=el('status'), entry=el('entry'), input=el('profile');
  const clock=el('clock'), button=el('submit');
  let session=null, sending=false, done=false, timer, pasted=false;
  const controller=new AbortController();
  function finish(heading,description) {
    if(done) return;
    done=true;
    controller.abort();
    clearInterval(timer);
    session=null; fragment='';
    input.value=''; entry.hidden=true; clock.hidden=true;
    title.textContent=heading; status.textContent=description;
  }
  function tick(){
    const left=Math.ceil((session.expires-Date.now())/1000);
    if(left<=0) return finish('Время истекло','Откройте новый QR-код на ПК и отсканируйте его ещё раз.');
    clock.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  }
  async function submit(){
    if(done || sending || !session) return;
    const value=input.value.trim();
    if(!value) return;
    if(value.includes('\0') || value.length>524288 || new TextEncoder().encode(value).length>524288) {
      status.textContent='Нужен текст без нулевых символов размером до 512 КБ.';
      return;
    }
    sending=true;
    status.textContent='Ждём подтверждения от компьютера…';
    button.disabled=true; input.value=''; entry.hidden=true;
    const timeout=setTimeout(()=>controller.abort(),25000);
    try {
      await VesperPhone.send(session,value,controller.signal);
      finish('ПК получил данные','Завершите импорт в Vesperythe на компьютере. Эту вкладку можно закрыть.');
    } catch {
      finish('Нет подтверждения','Проверьте окно Vesperythe на ПК. Если данные не пришли, создайте новый QR-код или выберите PairDrop.');
    } finally {clearTimeout(timeout);}
  }
  if(!fragment || self!==top) return;
  window.addEventListener('pagehide',()=>finish('Сеанс закрыт','Отсканируйте новый QR-код на ПК.'),{once:true});
  try {
    session=await VesperPhone.session(fragment);
  } catch {
    return finish('Код недоступен','Проверьте время на обоих устройствах и отсканируйте новый QR-код в браузере телефона.');
  } finally {fragment='';}
  if(done) {session=null;return;}
  clock.hidden=false; entry.hidden=false;
  status.textContent='После вставки текст сразу отправится на ПК. При ручном вводе нажмите кнопку.';
  timer=setInterval(tick,500); tick();
  input.addEventListener('paste',()=>{pasted=true;setTimeout(()=>{pasted=false;},0);});
  input.addEventListener('input',event=>{
    button.disabled=!input.value.trim();
    if(event.inputType==='insertFromPaste'||pasted) submit();
  });
  button.addEventListener('click',submit);
})();
