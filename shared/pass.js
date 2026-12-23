// shared/pass.js: medals, one record for the whole resort in localStorage under resort.medals: { game: 1 bronze, 2 silver, 3 gold, 4 diamond }
// Pass.award(id, tier, why) keeps the best and shows a card when it is a new one. The hub and the island read the same record
const Pass = {
  NAMES: ['', 'Bronze', 'Silver', 'Gold', 'Diamond'], q: [], busy: false,
  all() { try { return JSON.parse(localStorage.getItem('resort.medals')) || {}; } catch (e) { return {}; } },
  tier(id) { return this.all()[id] | 0; },
  award(id, tier, why) { tier = Math.min(4, tier | 0); if (tier < 1) return false; const a = this.all(); if ((a[id] | 0) >= tier) return false; a[id] = tier; try { localStorage.setItem('resort.medals', JSON.stringify(a)); } catch (e) { } this.q.push([tier, why]); this.next(); return true; },
  // what is left to win, for the foot of a menu
  line(id, names) { const t = this.tier(id); return t >= names.length ? `${this.NAMES[t]} medal won` : `Next medal: ${this.NAMES[t + 1].toLowerCase()}, ${names[t]}`; },
  medal: t => `<span class="medal m${t}"><i></i></span>`,
  next() {
    if (this.busy || !this.q.length) return; this.busy = true; const [t, why] = this.q.shift(), e = document.createElement('div'); e.className = 'medal-toast'; e.setAttribute('role', 'status'); let bits = ''; for (let i = 0; i < 26; i++) bits += `<u style="--a:${i * 14 + Math.random() * 10}deg;--d:${70 + Math.random() * 150}px;--c:${['#ffd23f', '#ff5a6a', '#3ec6ff', '#7cf25a', '#ff8ad8'][i % 5]}"></u>`;
    e.innerHTML = `<div class="burst">${bits}</div>${this.medal(t)}<div><b>${this.NAMES[t]} medal</b><small>${why}</small></div>`; document.body.appendChild(e); setTimeout(() => e.classList.add('out'), 4200); setTimeout(() => { e.remove(); this.busy = false; this.next(); }, 4600);
  },
};
