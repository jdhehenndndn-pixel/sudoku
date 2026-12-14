// Сливка — сиреневый котик в мелковой манере. Рисуется кодом, эмоции меняются.
(function (root) {
  'use strict';
  const EYE = '#3A2E2C';
  const M = { body: '#BDB2C2', ear: '#ECB8C2', blush: '#EEB0BC' };

  function head(mood) {
    let s = `<g filter="url(#fur)"><path d="M24 56 L30 12 L60 38Z" fill="${M.body}"/><path d="M96 56 L90 12 L60 38Z" fill="${M.body}"/></g>`
      + `<g filter="url(#grain)"><path d="M33 42 L35 23 L49 36Z" fill="${M.ear}"/><path d="M87 42 L85 23 L71 36Z" fill="${M.ear}"/></g>`
      + `<ellipse cx="60" cy="66" rx="43" ry="37" fill="${M.body}" filter="url(#fur)"/>`
      + `<g filter="url(#grain)" opacity=".85"><ellipse cx="37" cy="78" rx="8.5" ry="5.5" fill="${M.blush}"/><ellipse cx="83" cy="78" rx="8.5" ry="5.5" fill="${M.blush}"/></g>`;
    const ln = (d, w = 2.6) => `<path d="${d}" stroke="${EYE}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`;
    const dot = (x, y, r = 3.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${EYE}"/>`;
    let eyes, mouth;
    switch (mood) {
      case 'happy': eyes = ln('M41 67 Q47 59 53 67') + ln('M67 67 Q73 59 79 67'); mouth = ln('M53 80 Q60 88 67 80', 2.4); break;
      case 'calm': eyes = dot(47, 65) + dot(73, 65); mouth = ln('M55 81 Q60 85 65 81', 2.2); break;
      case 'sad': eyes = dot(47, 66, 3.1) + dot(73, 66, 3.1) + ln('M40 57 L51 54', 2.1) + ln('M80 57 L69 54', 2.1); mouth = ln('M54 85 Q60 79 66 85', 2.2); break;
      case 'drained': eyes = ln('M41 64 Q47 69 53 64') + ln('M67 64 Q73 69 79 64'); mouth = ln('M55 85 Q60 81 65 85', 2.2); break;
      case 'sleepy': eyes = ln('M41 64 Q47 69 53 64') + ln('M67 64 Q73 69 79 64'); mouth = `<ellipse cx="60" cy="83" rx="2.6" ry="3" fill="${EYE}"/>`; break;
      case 'curious': eyes = dot(47, 63, 3.8) + dot(73, 63, 3.8) + `<circle cx="48.3" cy="61.8" r="1.1" fill="#fff"/><circle cx="74.3" cy="61.8" r="1.1" fill="#fff"/>`; mouth = ln('M57 82 Q60 84 63 82', 2); break;
      default: eyes = dot(47, 65) + dot(73, 65); mouth = ln('M56 82 L64 82', 2.2);
    }
    const nose = `<path d="M56.5 72.5 L63.5 72.5 L60 76Z" fill="${EYE}"/><g stroke="${EYE}" stroke-width="1" opacity=".5"><path d="M18 72l14 2M18 79l14-1M102 72l-14 2M102 79l-14-1"/></g>`;
    return s + eyes + nose + mouth;
  }
  const face = (mood, style = '', cls = '') => `<svg class="${cls}" style="${style}" viewBox="0 0 120 106" aria-hidden="true">${head(mood)}</svg>`;
  const paws = (style = '', cls = '') => `<svg class="${cls}" style="${style}" viewBox="0 0 120 30" aria-hidden="true"><g filter="url(#fur)"><ellipse cx="37" cy="15" rx="14" ry="9" fill="${M.body}"/><ellipse cx="83" cy="15" rx="14" ry="9" fill="${M.body}"/></g><path d="M32 19v-4M37 20v-4M42 19v-4M78 19v-4M83 20v-4M88 19v-4" stroke="${EYE}" stroke-width="1.3" stroke-linecap="round" opacity=".45"/></svg>`;
  // выглядывает из-за элемента: голова позади, лапки поверх края
  const peek = (mood, w, right) => { const k = w / 120; return face(mood, `width:${w}px;right:${right}px;top:${-88 * k}px`, 'm-head') + paws(`width:${w}px;right:${right}px;top:${-15 * k}px`, 'm-paws'); };
  function flower(c, size, center = '#F6E7B8') {
    let p = ''; for (let i = 0; i < 5; i++) p += `<ellipse cx="30" cy="15" rx="9" ry="13" fill="${c}" transform="rotate(${i * 72} 30 30)"/>`;
    return `<svg width="${size}" height="${size}" viewBox="0 0 60 60" aria-hidden="true"><g filter="url(#grain)">${p}<circle cx="30" cy="30" r="7" fill="${center}"/></g></svg>`;
  }
  root.Mascot = { face, paws, peek, flower, MOODS: ['drained', 'sad', 'neutral', 'calm', 'happy'] };
})(this);
