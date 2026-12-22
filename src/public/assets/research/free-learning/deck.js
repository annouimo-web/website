// Reveal owns slide and fragment state. Redraw only our two animated scenes.
const tex=source=>katex.renderToString(source,{throwOnError:true});
document.querySelectorAll('[data-tex]').forEach(el=>el.innerHTML=tex(el.textContent));
