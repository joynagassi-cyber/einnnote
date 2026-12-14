/*
 * Prépare le jeu d'icônes à partir du PNG généré.
 *
 * Le visuel source n'est pas carré bord à bord : la tuile arrondie flotte sur
 * un fond crème. On recadre d'abord sur la tuile réelle, puis on reconstruit
 * un masque d'arrondi propre — sinon l'icône traîne un liseré clair et un
 * rayon approximatif, ce qui se voit sur un dock sombre.
 */
const { Resvg } = require("/tmp/svgtool/node_modules/@resvg/resvg-js");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const SRC = "design/logo-png-final.png";
const OUT = "design/pack";
fs.mkdirSync(OUT, { recursive: true });

const sh = (cmd, args) => execFileSync(cmd, args, { stdio: "pipe" });

/* 1. Recadrage sur la tuile : on isole la zone non-crème. */
const trim = "/tmp/trim.png";
sh("convert", [SRC, "-fuzz", "6%", "-trim", "+repage", trim]);
const geo = sh("identify", ["-format", "%w %h", trim]).toString().split(" ").map(Number);
const side = Math.min(...geo);
console.log(`tuile recadrée : ${geo[0]}x${geo[1]} → carré ${side}`);

/* Le recadrage peut ne pas être carré (la tuile l'est visuellement) : on
   centre un carré de côté `side`. */
const square = "/tmp/square.png";
sh("convert", [trim, "-gravity", "center", "-extent", `${side}x${side}`, square]);

/* 2. Masque d'arrondi neuf, rayon calé sur la tuile observée (~22 %). */
const r = Math.round(side * 0.222);
const mask = "/tmp/round_mask.png";
sh("convert", ["-size", `${side}x${side}`, "xc:black", "-fill", "white",
  "-draw", `roundrectangle 0,0,${side - 1},${side - 1},${r},${r}`, mask]);

const mark = "design/einnote-mark.png";
sh("convert", [square, mask, "-alpha", "off", "-compose", "CopyOpacity",
  "-composite", "-strip", mark]);
console.log("marque avec transparence :", mark);

/* 3. Déclinaisons. */
const at = (size, dest) =>
  sh("convert", [mark, "-resize", `${size}x${size}`, "-strip", dest]);

at(1024, path.join(OUT, "einnote-icon-1024.png"));
at(512, path.join(OUT, "einnote-icon-512.png"));
at(192, path.join(OUT, "einnote-icon-192.png"));

/* iOS applique son propre masque : l'icône doit être opaque. */
sh("convert", [mark, "-background", "#0B6E66", "-alpha", "remove", "-alpha", "off",
  "-resize", "180x180", "-strip", path.join(OUT, "einnote-apple-touch-icon-180.png")]);

/* Maskable : la marque à 76 %, posée sur le sarcelle de la marque, bord à
   bord et sans coins arrondis — Android rogne lui-même jusqu'au bord. On
   n'échantillonne pas la couleur du fichier (elle dérive d'un rendu), on la
   pose : c'est la teinte contractuelle de l'application. */
const inner = `${Math.round(512 * 0.76)}x${Math.round(512 * 0.76)}`;
sh("convert", [mark, "-resize", inner, "-strip", "/tmp/inner.png"]);
sh("convert", ["-size", "512x512", "xc:#0B6E66", "/tmp/inner.png",
  "-gravity", "center", "-composite", "-flatten", "-strip",
  path.join(OUT, "einnote-icon-maskable-512.png")]);

/* favicon multi-résolutions */
const favs = [];
for (const s of [16, 32, 48]) {
  const p = `/tmp/fav_${s}.png`;
  sh("convert", [mark, "-resize", `${s}x${s}`, "-strip", p]);
  favs.push(p);
}
sh("convert", [...favs, path.join(OUT, "einnote-favicon.ico")]);

console.log("jeu généré :");
for (const f of fs.readdirSync(OUT).sort()) {
  const { size } = fs.statSync(path.join(OUT, f));
  console.log(`  ${f.padEnd(38)} ${Math.round(size / 1024)} ko`);
}
