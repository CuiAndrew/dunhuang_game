export class TutorialController {
  constructor({ root, onDone = () => {}, schedule, cancel } = {}) {
    this.onDone = onDone;
    this.schedule = schedule ?? ((callback, delay) => globalThis.setTimeout(callback, delay));
    this.cancel = cancel ?? (timer => globalThis.clearTimeout(timer));
    this.step = 0;
    this.active = false;
    this.suspended = false;
    this.timer = null;
    this.steps = [
      { key: 'lane', title: '左右换道', body: '左右滑动，或按 ← / →。练习期间没有障碍，也不计分。', icon: '↔' },
      { key: 'jump', title: '向上跳跃', body: '向上滑动，或按空格 / ↑，越过石箱、碎石和火盆。', icon: '↑' },
      { key: 'slide', title: '向下滑铲', body: '向下滑动，或按 ↓ / S，穿过低矮石门。', icon: '↓' },
      { key: 'done', title: '准备出发', body: '撞上障碍会扣心，三心耗尽就会被石兽追上。按 F 或点神行加速，按 P 暂停。', icon: '✦' }
    ];
    this.el = document.createElement('div');
    this.el.className = 'tutorial';
    this.el.setAttribute('aria-label', '操作教学');
    this.el.innerHTML = `<div class="tutorial-card"><div class="tutorial-step"></div><div class="tutorial-icon" aria-hidden="true"></div><h2></h2><p></p><div class="tutorial-dots" aria-hidden="true"></div><button type="button">下一步</button></div>`;
    root.append(this.el);
    this.el.querySelector('button').onclick = () => this.next();
  }
  cancelPending() { this.cancel(this.timer); this.timer = null; }
  show() { this.cancelPending(); this.active = true; this.suspended = false; this.step = 0; this.render(); }
  hide() { this.cancelPending(); this.active = false; this.el.classList.remove('show'); }
  setSuspended(value) {
    this.suspended = value;
    if (value) this.cancelPending();
    this.el.classList.toggle('show', this.active && !value);
  }
  next() {
    if (!this.active || this.suspended) return;
    this.cancelPending();
    if (this.step === this.steps.length - 1) { this.hide(); this.onDone(); return; }
    this.step++;
    this.render();
  }
  satisfy(action) {
    if (!this.active || this.suspended || this.timer !== null) return;
    if (this.steps[this.step].key !== action) return;
    const expected = this.step;
    this.timer = this.schedule(() => {
      this.timer = null;
      if (this.active && !this.suspended && this.step === expected) this.next();
    }, 180);
  }
  render() {
    const step = this.steps[this.step];
    this.el.classList.toggle('show', this.active && !this.suspended);
    this.el.querySelector('.tutorial-step').textContent = `练习 ${this.step + 1} / ${this.steps.length}`;
    this.el.querySelector('.tutorial-icon').textContent = step.icon;
    this.el.querySelector('h2').textContent = step.title;
    this.el.querySelector('p').textContent = step.body;
    this.el.querySelector('button').textContent = step.key === 'done' ? '开始旅程' : '下一步';
    this.el.querySelector('.tutorial-dots').innerHTML = this.steps.map((_, i) => `<i class="${i === this.step ? 'on' : ''}"></i>`).join('');
  }
  dispose() { this.hide(); this.el.remove(); }
}
