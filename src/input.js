/* Klavye + dokunmatik girdiyi tek arayüzde toplar.
   e.code kullanılır: Türkçe klavye düzeni ve Caps Lock durumundan etkilenmez. */

const KEYMAP = {
  ArrowUp:'up',    KeyW:'up',
  ArrowDown:'down',KeyS:'down',
  ArrowLeft:'left',KeyA:'left',
  ArrowRight:'right',KeyD:'right',
  Space:'handbrake',
};

export class Input {
  constructor(){
    this.up = this.down = this.left = this.right = this.handbrake = false;

    addEventListener('keydown', e=>{
      const k = KEYMAP[e.code];
      if(k){ this[k] = true; e.preventDefault(); }
    });
    addEventListener('keyup', e=>{
      const k = KEYMAP[e.code];
      if(k) this[k] = false;
    });
    // sekme arka plana geçince basılı tuşlar takılı kalmasın
    addEventListener('blur', ()=>{ this.up = this.down = this.left = this.right = this.handbrake = false; });

    this.#bindTouch('tg','up');   this.#bindTouch('tb','down');
    this.#bindTouch('tl','left'); this.#bindTouch('tr','right');
    this.#bindTouch('th','handbrake');
  }

  #bindTouch(id, prop){
    const el = document.getElementById(id);
    if(!el) return;
    el.addEventListener('pointerdown', e=>{ e.preventDefault(); this[prop] = true; });
    el.addEventListener('pointerup',    ()=>{ this[prop] = false; });
    el.addEventListener('pointerleave', ()=>{ this[prop] = false; });
    el.addEventListener('pointercancel',()=>{ this[prop] = false; });
  }

  get steer(){ return (this.left?-1:0) + (this.right?1:0); }
}
