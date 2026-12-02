(function () {
'use strict';
var $ = function (s) { return document.querySelector(s); };
var NS = 'http://www.w3.org/2000/svg';
var P = [[30,236],[75,214],[120,196],[165,170],[205,152],[245,124],[280,104],[312,78],[340,56]];
var STEPS = 8, MAX_LV = 6, TIME = 8000;
var OPS = {
  add: { sym: '+', name: 'Adição', say: 'mais' },
  sub: { sym: '−', name: 'Subtração', say: 'menos' },
  mul: { sym: '×', name: 'Multiplicação', say: 'vezes' },
  div: { sym: '÷', name: 'Divisão', say: 'dividido por' }
};
var KEYS = ['add', 'sub', 'mul', 'div'];
var mode = 'mix', startLv = 1, S = null, soundOn = true, toastT = 0;

function rnd(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function pick(arr) { return arr[rnd(0, arr.length - 1)]; }
function shuffle(arr) {
  for (var i = arr.length - 1; i > 0; i--) { var j = rnd(0, i), t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
  return arr;
}
function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }

/* ---------- Matemática: geração de perguntas por nível ---------- */
function gen(op, lv) {
  var a, b, r, c, d, q;
  if (op === 'add') {
    c = [null, [1,9,1,9], [5,20,1,9], [10,50,10,50], [20,99,11,99], [100,500,10,300], [100,999,100,999]][lv];
    a = rnd(c[0], c[1]); b = rnd(c[2], c[3]); r = a + b;
  } else if (op === 'sub') {
    c = [null, [2,10,1], [10,20,3], [20,60,5], [30,99,11], [100,500,20], [200,999,50]][lv];
    a = rnd(c[0], c[1]); b = rnd(c[2], a - 1); r = a - b;
  } else if (op === 'mul') {
    if (lv === 1) { a = pick([2,5,10]); b = rnd(1,5); }
    else if (lv === 2) { a = rnd(2,5); b = rnd(1,10); }
    else if (lv === 3) { a = rnd(2,9); b = rnd(2,9); }
    else if (lv === 4) { a = rnd(6,12); b = rnd(6,12); }
    else if (lv === 5) { a = rnd(11,15); b = rnd(3,12); }
    else { a = rnd(12,25); b = rnd(4,12); }
    r = a * b;
  } else {
    if (lv === 1) { d = pick([2,5,10]); q = rnd(1,5); }
    else if (lv === 2) { d = rnd(2,5); q = rnd(1,10); }
    else if (lv === 3) { d = rnd(2,9); q = rnd(2,9); }
    else if (lv === 4) { d = rnd(6,12); q = rnd(6,12); }
    else if (lv === 5) { d = rnd(2,12); q = rnd(10,30); }
    else { d = rnd(3,15); q = rnd(12,40); }
    a = d * q; b = d; r = q;
  }
  return { op: op, a: a, b: b, r: r, text: a + ' ' + OPS[op].sym + ' ' + b };
}

function options(q) {
  var a = q.a, b = q.b, r = q.r, op = q.op, cand = [];
  if (op === 'add') cand = [r + 1, r - 1, r + 2, r - 2, r + 10, r - 10, a - b];
  else if (op === 'sub') cand = [r + 1, r - 1, r + 2, r - 2, r + 10, r - 10, a + b];
  else if (op === 'mul') cand = [r + a, r - a, r + b, r - b, r + 1, r - 1, (a + 1) * b, (a - 1) * b];
  else cand = [r + 1, r - 1, r + 2, r - 2, r + 3, b, a - b];
  var seen = {}, out = [];
  shuffle(cand).forEach(function (v) {
    if (out.length < 3 && v >= 0 && v !== r && !seen[v]) { seen[v] = 1; out.push(v); }
  });
  var guard = 0;
  while (out.length < 3 && guard++ < 50) {
    var v = r + rnd(3, 15) * (Math.random() < .5 ? 1 : -1);
    if (v >= 0 && v !== r && !seen[v]) { seen[v] = 1; out.push(v); }
  }
  out.push(r);
  return shuffle(out);
}

function tip(q) {
  var a = q.a, b = q.b, r = q.r;
  if (q.op === 'add') {
    if (a < 10 && b < 10 && r > 10) {
      var need = 10 - a;
      return a + ' + ' + b + ' = ' + r + '. Complete 10 primeiro: ' + a + ' + ' + need + ' = 10 e sobram ' + (b - need) + '.';
    }
    return a + ' + ' + b + ' = ' + r + '. Some as dezenas e depois as unidades.';
  }
  if (q.op === 'sub') return a + ' − ' + b + ' = ' + r + '. Confira pela soma: ' + r + ' + ' + b + ' = ' + a + '.';
  if (q.op === 'mul') return a + ' × ' + b + ' = ' + r + '. Pense em ' + b + ' grupos de ' + a + '.';
  return a + ' ÷ ' + b + ' = ' + r + ', porque ' + b + ' × ' + r + ' = ' + a + '.';
}

/* ---------- Estado ---------- */
function fresh() {
  return {
    level: startLv, stage: 1, step: 0, hearts: 3, score: 0, streak: 0, bestStreak: 0, wrongRun: 0,
    cur: null, locked: true, t0: 0, answered: 0, right: 0, lastKey: '', pendingOver: false,
    asked: { add: [0,0], sub: [0,0], mul: [0,0], div: [0,0] }, miss: []
  };
}

/* ---------- Som ---------- */
var ac = null;
function tone(f, t0, dur, type, vol) {
  var o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, ac.currentTime + t0);
  g.gain.exponentialRampToValueAtTime(vol || 0.15, ac.currentTime + t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t0 + dur);
  o.connect(g); g.connect(ac.destination);
  o.start(ac.currentTime + t0); o.stop(ac.currentTime + t0 + dur + 0.05);
}
function sfx(kind) {
  if (!soundOn) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    if (kind === 'ok') { tone(660, 0, .12, 'triangle'); tone(880, .1, .18, 'triangle'); }
    else if (kind === 'no') { tone(240, 0, .18, 'sawtooth', .08); tone(170, .15, .26, 'sawtooth', .08); }
    else if (kind === 'up') { tone(523, 0, .12, 'triangle'); tone(659, .1, .12, 'triangle'); tone(784, .2, .12, 'triangle'); tone(1047, .3, .25, 'triangle'); }
    else if (kind === 'win') { [523,659,784,1047,1319].forEach(function (f, i) { tone(f, i * .12, .22, 'triangle'); }); }
  } catch (e) {}
}

/* ---------- Cena ---------- */
var pipo = $('#pipo'), pipoBody = $('#pipoBody'), fx = $('#fx'), stonesG = $('#stones');
var stones = [];
P.forEach(function (p, i) {
  if (i === 0) return;
  var e = document.createElementNS(NS, 'ellipse');
  e.setAttribute('cx', p[0]); e.setAttribute('cy', p[1] + 3); e.setAttribute('rx', 5); e.setAttribute('ry', 2.4);
  e.setAttribute('class', 'stone');
  stonesG.appendChild(e); stones[i] = e;
});
function place(step) {
  pipo.style.transform = 'translate(' + P[step][0] + 'px,' + P[step][1] + 'px)';
  stones.forEach(function (s, i) { if (s) s.classList.toggle('on', i <= step && step > 0); });
}
function mood(m) { pipo.setAttribute('class', 'pipo mood-' + (m || '')); }
function anim(cls) {
  pipoBody.classList.remove('hop', 'shake');
  void pipoBody.getBoundingClientRect();
  pipoBody.classList.add(cls);
}
function sparks(step) {
  var colors = ['var(--sun)', 'var(--accent)', 'var(--good)', 'var(--pipo)'];
  for (var i = 0; i < 10; i++) {
    var c = document.createElementNS(NS, 'circle');
    var ang = (Math.PI * 2 * i) / 10, dist = rnd(18, 34);
    c.setAttribute('cx', P[step][0]); c.setAttribute('cy', P[step][1] - 18);
    c.setAttribute('r', rnd(2, 3.5));
    c.setAttribute('fill', colors[i % 4]);
    c.setAttribute('class', 'spark');
    c.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
    c.style.setProperty('--dy', Math.sin(ang) * dist - 8 + 'px');
    fx.appendChild(c);
    (function (n) { setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 800); })(c);
  }
}
function toast(msg) {
  var t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(function () { t.classList.remove('show'); }, 1900);
}

/* ---------- Telas ---------- */
var screens = ['menu', 'play', 'summit', 'over'];
function show(name) {
  screens.forEach(function (s) { $('#screen-' + s).hidden = (s !== name); });
  $('#menuBtn').hidden = (name === 'menu');
  $('#scene').classList.toggle('won', name === 'summit');
  if (name === 'menu') { mood(''); S = null; place(0); updateBest(); }
  window.scrollTo(0, 0);
}
function updateBest() {
  var b = parseInt(store('pipo-best') || '0', 10) || 0;
  $('#bestTxt').textContent = b > 0 ? 'Seu recorde: ' + b + ' pontos' : '';
}
function bump(el) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }

function renderHearts() {
  var h = $('#hearts'); h.textContent = '';
  for (var i = 0; i < 3; i++) {
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M12 21s-7.5-4.6-9.6-9.4C.8 8 2.8 4 6.5 4c2 0 3.6 1 4.5 2.6C11.9 5 13.5 4 15.5 4c3.7 0 5.7 4 4.1 7.6C19.5 16.4 12 21 12 21z');
    p.setAttribute('class', 'heart' + (i >= S.hearts ? ' lost' : ''));
    s.appendChild(p); h.appendChild(s);
  }
  h.setAttribute('aria-label', S.hearts + ' de 3 vidas');
}
function renderHud() {
  $('#score').textContent = S.score;
  $('#lvl').textContent = S.level;
  $('#streak').textContent = S.streak;
  $('#stepTxt').textContent = 'Passo ' + S.step + ' de ' + STEPS + ' · Montanha ' + S.stage;
  $('#stepBar').style.width = (S.step / STEPS * 100) + '%';
  renderHearts();
}

/* ---------- Timer de bônus ---------- */
function startTimer() {
  var b = $('#timerBar');
  b.style.transition = 'none'; b.style.transform = 'scaleX(1)';
  void b.offsetWidth;
  b.style.transition = 'transform ' + TIME + 'ms linear'; b.style.transform = 'scaleX(0)';
  S.t0 = performance.now();
}
function stopTimer() {
  var b = $('#timerBar'), cs = getComputedStyle(b).transform;
  b.style.transition = 'none'; if (cs && cs !== 'none') b.style.transform = cs;
}

/* ---------- Fluxo do jogo ---------- */
function newQuestion() {
  var op = mode === 'mix' ? pick(KEYS) : mode, q, tries = 0;
  do { q = gen(op, S.level); tries++; } while (q.text === S.lastKey && tries < 6);
  S.lastKey = q.text; q.opts = options(q); S.cur = q;
  $('#opName').textContent = OPS[op].name + ' · nível ' + S.level;
  var eq = $('#eq');
  eq.textContent = q.text + ' = ?';
  eq.setAttribute('aria-label', q.a + ' ' + OPS[op].say + ' ' + q.b + ' é igual a quanto?');
  var box = $('#answers'); box.textContent = '';
  q.opts.forEach(function (v, i) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'answer'; b.setAttribute('data-i', i);
    var k = document.createElement('kbd'); k.textContent = i + 1;
    var sp = document.createElement('span'); sp.textContent = v;
    b.appendChild(k); b.appendChild(sp); box.appendChild(b);
  });
  var f = $('#feedback'); f.textContent = ''; f.className = 'feedback';
  $('#nextBtn').hidden = true;
  mood('');
  S.locked = false;
  startTimer();
}

function answer(i) {
  if (!S || S.locked) return;
  S.locked = true; stopTimer();
  var q = S.cur, val = q.opts[i], ok = (val === q.r);
  var elapsed = performance.now() - S.t0;
  var btns = $('#answers').querySelectorAll('.answer');
  var fb = $('#feedback');
  btns.forEach(function (b, j) {
    b.disabled = true;
    if (q.opts[j] === q.r) b.classList.add('right');
    else if (j === i) b.classList.add('wrong');
    else b.classList.add('dim');
  });
  S.asked[q.op][0]++; S.answered++;

  if (ok) {
    S.asked[q.op][1]++; S.right++; S.streak++; S.wrongRun = 0;
    if (S.streak > S.bestStreak) S.bestStreak = S.streak;
    var speed = Math.round(Math.max(0, 1 - elapsed / TIME) * 6);
    var pts = 10 + S.level * 2 + Math.min(S.streak, 5) * 2 + speed;
    S.score += pts; S.step++;
    fb.className = 'feedback ok';
    fb.innerHTML = '<strong>' + pick(['Isso!', 'Mandou bem!', 'Certo!', 'Subindo!']) + '</strong> +' + pts + ' pontos' + (speed >= 4 ? ' (resposta rápida!)' : '');
    mood('happy'); anim('hop'); place(S.step); sparks(S.step); sfx('ok');
    if (S.streak % 3 === 0 && S.level < MAX_LV) {
      S.level++; toast('Nível ' + S.level + '! As contas ficaram mais difíceis'); setTimeout(function () { sfx('up'); }, 250);
    } else if (S.streak > 0 && S.streak % 3 === 0) {
      toast('Sequência de ' + S.streak + '!');
    }
    renderHud(); bump($('#score'));
    if (S.step >= STEPS) setTimeout(summit, 1300);
    else setTimeout(function () { if (S && S.locked && screenIs('play')) newQuestion(); }, 1100);
  } else {
    S.streak = 0; S.wrongRun++; S.hearts--;
    S.miss.push({ text: q.text, r: q.r, got: val });
    if (S.step > 0) S.step--;
    fb.className = 'feedback no';
    fb.innerHTML = '<strong>Quase!</strong> A resposta era ' + q.r + '. ' + tip(q);
    mood('sad'); anim('shake'); place(S.step); sfx('no');
    if (S.wrongRun >= 2 && S.level > 1) {
      S.level--; S.wrongRun = 0; toast('Vamos treinar um nível abaixo');
    }
    renderHud();
    var nb = $('#nextBtn');
    if (S.hearts <= 0) { S.pendingOver = true; nb.textContent = 'Ver resultado'; }
    else { S.pendingOver = false; nb.textContent = 'Continuar'; }
    nb.hidden = false; nb.focus({ preventScroll: true });
  }
}
function screenIs(n) { return !$('#screen-' + n).hidden; }

function stars(n) {
  var box = $('#stars'); box.textContent = '';
  for (var i = 0; i < 3; i++) {
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', i < n ? 'on' : '');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', 'M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z');
    p.setAttribute('stroke-linejoin', 'round');
    s.appendChild(p); box.appendChild(s);
  }
}
function saveBest() {
  var b = parseInt(store('pipo-best') || '0', 10) || 0;
  if (S.score > b) store('pipo-best', String(S.score));
}
function accText() {
  return S.answered ? Math.round(S.right / S.answered * 100) : 0;
}

function summit() {
  if (!S) return;
  var n = Math.max(1, S.hearts);
  saveBest(); sfx('win'); mood('happy');
  $('#summitTitle').textContent = 'Montanha ' + S.stage + ' conquistada!';
  $('#summitScore').textContent = S.score + ' pontos';
  $('#summitInfo').textContent = 'Acertos: ' + accText() + '% · Maior sequência: ' + S.bestStreak + ' · Nível atual: ' + S.level;
  stars(n);
  show('summit');
  sparks(STEPS); sparks(STEPS);
}

function gameOver() {
  saveBest(); mood('sad');
  $('#overScore').textContent = S.score + ' pontos';
  var best = parseInt(store('pipo-best') || '0', 10) || 0;
  $('#overMsg').textContent = (S.score >= best && S.score > 0 ? 'Novo recorde! ' : '') + 'Você acertou ' + accText() + '% das contas e chegou ao nível ' + S.level + '.';
  var rows = $('#accRows'); rows.textContent = '';
  KEYS.forEach(function (k) {
    var a = S.asked[k]; if (!a[0]) return;
    var row = document.createElement('div'); row.className = 'row';
    var nm = document.createElement('span'); nm.textContent = OPS[k].name;
    var bar = document.createElement('div'); bar.className = 'bar';
    var i = document.createElement('i'); i.style.width = Math.round(a[1] / a[0] * 100) + '%'; bar.appendChild(i);
    var num = document.createElement('span'); num.className = 'num'; num.textContent = a[1] + '/' + a[0];
    row.appendChild(nm); row.appendChild(bar); row.appendChild(num); rows.appendChild(row);
  });
  var list = $('#missList'); list.textContent = '';
  var recent = S.miss.slice(-4).reverse();
  recent.forEach(function (m) {
    var li = document.createElement('li');
    li.innerHTML = '<b>' + m.text + ' = ' + m.r + '</b> · você marcou ' + m.got;
    list.appendChild(li);
  });
  $('#missBox').hidden = recent.length === 0;
  show('over');
}

function startGame() {
  S = fresh();
  S.locked = true;
  place(0); mood('');
  renderHud();
  show('play');
  newQuestion();
}

/* ---------- Eventos ---------- */
function radio(groupSel, attr, cb) {
  var g = $(groupSel);
  g.addEventListener('click', function (e) {
    var b = e.target.closest('[role="radio"]'); if (!b) return;
    g.querySelectorAll('[role="radio"]').forEach(function (x) { x.setAttribute('aria-checked', x === b ? 'true' : 'false'); });
    cb(b.getAttribute(attr));
  });
}
radio('#modeChips', 'data-mode', function (v) { mode = v; });
radio('#lvlChips', 'data-lvl', function (v) { startLv = parseInt(v, 10); });

$('#startBtn').addEventListener('click', function () { sfx('up'); startGame(); });
$('#answers').addEventListener('click', function (e) {
  var b = e.target.closest('.answer'); if (b) answer(parseInt(b.getAttribute('data-i'), 10));
});
$('#nextBtn').addEventListener('click', function () {
  if (!S) return;
  if (S.pendingOver) gameOver(); else newQuestion();
});
$('#nextMtnBtn').addEventListener('click', function () {
  S.stage++; S.step = 0; S.hearts = Math.min(3, S.hearts + 1);
  place(0); mood(''); renderHud(); show('play'); newQuestion();
  toast('Montanha ' + S.stage + ': vamos lá!');
});
$('#againBtn').addEventListener('click', startGame);
$('#menuBtn').addEventListener('click', function () { stopTimer(); show('menu'); });
$('#summitMenuBtn').addEventListener('click', function () { show('menu'); });
$('#overMenuBtn').addEventListener('click', function () { show('menu'); });
$('#soundBtn').addEventListener('click', function () {
  soundOn = !soundOn;
  this.textContent = 'Som: ' + (soundOn ? 'ligado' : 'desligado');
  this.setAttribute('aria-pressed', String(soundOn));
});
document.addEventListener('keydown', function (e) {
  if (!S || !screenIs('play') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key >= '1' && e.key <= '4') { answer(parseInt(e.key, 10) - 1); }
  else if (e.key === 'Enter' && !$('#nextBtn').hidden && document.activeElement !== $('#nextBtn')) { $('#nextBtn').click(); }
});

place(0); updateBest();
})();
