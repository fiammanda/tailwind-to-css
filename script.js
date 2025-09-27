import postcss from "https://esm.sh/postcss";
import postcssCalc from "https://esm.sh/postcss-calc";
import postcssCustomProperties from "https://esm.sh/postcss-custom-properties";
import postcssMergeRules from "https://esm.sh/postcss-merge-rules";
import prettier from "https://esm.sh/prettier/standalone";
import parserCss from "https://esm.sh/prettier/parser-postcss";

const el = {
  raw: document.querySelector("textarea"),
  res: document.querySelector("pre"),
  copy: document.querySelector("[aria-label=copy]"),
};

el.copy.addEventListener("click", (e) => {
  navigator.clipboard.writeText(el.res.textContent).then(() => {
    el.copy.classList.add("active");
    setTimeout(() => {
      el.copy.removeAttribute("class");
    }, 1000);
  });
});

el.raw.addEventListener("change", (e) => {
  const val = el.raw.value.trim()
    .replace(/\s?\n\s*/g, " ")
    .replace(/(group|peer)(?!-) ?/g, "")
    .split("<");
  const tag = [], cls = [];
  if (val.length === 1) {
    if (val[0]) {
      tag.push("div");
      cls.push(val[0]);
    } else {
      el.res.textContent = "";
      return;
    }
  } else {
    val.forEach((e) => {
      if (e.includes("class")) {
        tag.push(e.split(` `)[0]);
        cls.push(e.split(/class=["']/)[1].split(`"`)[0]);
      }
    });
  }

  const add = document.createElement("style");
  add.setAttribute("type", "text/tailwindcss");
  add.textContent = `@layer components {${
    cls.map((c, i) => `\n  #tw-${i} { @apply ${c}; }`).join("")
  }\n}`;
  document.head.appendChild(add);

  setTimeout(async () => {
    const c0 = Array.from(document.querySelectorAll("style")).find(s => s.textContent.trim().startsWith("/*! tailwindcss"));
    if (!c0 || !c0.textContent) {
      el.res.textContent = "Something went wrong. Check the code please!"
      add.remove();
      document.querySelector(`script[src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"]`)?.remove();
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4";
      document.head.appendChild(s);
      return;
    }
    const c1 = c0.textContent.split("@layer theme {")[1].split("\n}")[0].split("\n").slice(1, -1);
    const c2 = c0.textContent.split("@layer components {")[1].split("\n}")[0].split("\n").slice(1);
    const c3 = [`:root {`];
    for (let i = c1.length - 1; i >= 0; i--) {
      if (c1[i].trim().startsWith("--color")) {
        c3.push(c1[i].slice(2));
        c1.splice(i, 1);
      }
    }
    c1.push(
      "  --tw-translate-x: 0;",
      "  --tw-translate-y: 0;",
      "  --tw-translate-z: 0;",
      "}"
    );
    let css = await processStyle(c1.join("\n") + c2.join("\n"));
    css = c3.length > 2 
      ? c3.join("\n") + "\n}" + css.slice(css.indexOf("}")+1)
      : css.slice(css.indexOf("}")+2);
    el.res.textContent = css
      .replace(/#tw-(\d+)/g, (_, id) => { return tag[id] })
      .replace(/\s+;/g, ";")
      //.replace(/\s+@supports.+?}/g, "")
      .replace(/calc\(infinity \* 1px\)/g, "100rem")
      .replace(/transition-property: (.+);\s+transition-timing-function: (.+;\s+)transition-duration: (.+?);/g, "transition: $3 $2transition-property: $1;");
    c0.textContent = "";
    add.remove();
  }, 100);
});

el.raw.focus();

document.querySelector("main").removeAttribute("class");

function postcssApplyVars() {
  return {
    postcssPlugin: "apply-vars",
    Rule(rule) {
      const vars = {};
      rule.walkDecls(decl => {
        if (decl.prop.startsWith("--")) {
          vars[decl.prop] = decl.value;
          decl.remove();
        } else if (decl.value.includes("var")) {
          decl.value = decl.value.replace(/var\((.+?)\)/g, (_, v) => {
            return vars[(v.endsWith(",") ? v.slice(0, -1) : v)] || `var(${v})`;
          });
        }
      });
    }
  };
}
postcssApplyVars.postcss = true;

async function processStyle(text) {
  let result = await postcss([
    postcssCalc({ preserve: false }),
    postcssCustomProperties({ preserve: false }),
    postcssMergeRules(),
    postcssApplyVars(),
  ]).process(text, { from: undefined });
  return prettier.format(result.css, { parser: "css", plugins: [parserCss], printWidth: 10000 });
}

function mixColor(text) {
  const regex = /color-mix\(\s*in\s*srgb\s*,\s*oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)\s+([\d.]+)%\s*,\s*transparent\s*\)/g;
  return text.replace(regex, (_, L, C, H, a)=>{
    const [h, s, l] = convert(parseFloat(L)/100, parseFloat(C), parseFloat(H));
    return `hsl(${h} ${s} ${l} / ${parseFloat(a)/100})`;
  });
}
function formatColor(v) {
  return v % 1 === 0 ? v.toString() : v.toFixed(1);
}

function convertColor(L, C, H) {
  const hRad = H * Math.PI / 180;
  const A = Math.cos(hRad) * C;
  const B = Math.sin(hRad) * C;

  let r =  1.2270138511*L + 0.5577999807*A - 0.2818119802*B;
  let g =  0.3963377774*L + 0.7290803721*A - 0.1251186675*B;
  let b = -0.0405801784*L - 0.0060704704*A + 0.9235564045*B;

  r = Math.min(Math.max(r, 0), 1);
  g = Math.min(Math.max(g, 0), 1);
  b = Math.min(Math.max(b, 0), 1);

  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, l = (max+min)/2;
  if (max === min) {
    h=s=0;
  } else {
    const d = max - min;
    s = l> 0.5 ? d/(2-max-min) : d/(max+min);
    switch (max) {
      case r: h=(g-b)/d + (g < b ? 6 : 0); break;
      case g: h=(b-r)/d + 2; break;
      case b: h=(r-g)/d + 4; break;
    }
    h/=6;
  }
  return [ format(h*360), format(s*100), format(l*100) ];
}
