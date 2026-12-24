#!/usr/bin/env node
// Retire ce que install.mjs a installé, et rien d'autre, d'après le registre écrit à l'installation.
import { HARNAIS } from "./src/harnais.mjs";
import { desinstaller, desinstallerMoteur, harnaisInstalles, lireRegistre } from "./src/registre.mjs";
import { arreter, choisir } from "./src/saisie.mjs";

const AIDE = `Usage : uninstall.sh | uninstall.cmd [options]

Sans option : montre les harnais équipés et demande lesquels nettoyer.
  --tous               retire tout, sans question
  --harnais a,b        retire ces harnais
  --liste              affiche ce qui serait retiré, sans rien modifier
  --aide               affiche ce texte`;

const args = process.argv.slice(2);
const options = { tous: false, harnais: null, liste: false };
while (args.length) {
	const a = args.shift();
	if (a === "--aide" || a === "--help" || a === "-h") {
		console.log(AIDE);
		process.exit(0);
	} else if (a === "--harnais") options.harnais = (args.shift() ?? "").split(",").filter(Boolean);
	else if (a === "--tous" || a === "--liste") options[a.slice(2)] = true;
	else arreter(`Option inconnue : ${a}\n\n${AIDE}`);
}

const { harnais: registre } = lireRegistre();
if (!Object.keys(registre).length) {
	console.log("Rien à retirer : aucune installation enregistrée.");
	process.exit(0);
}
const nomDe = (id) => HARNAIS.find((h) => h.id === id)?.nom ?? id;
const installes = harnaisInstalles().map((id) => ({ id, nom: nomDe(id), detail: `${registre[id].length} fichier(s)` }));

if (options.liste) {
	for (const [id, operations] of Object.entries(registre)) {
		console.log(`\n${id === "moteur" ? "Lecteur et sons (retirés avec le dernier harnais)" : nomDe(id)}`);
		for (const o of operations) console.log(`  ${o.type === "depot" ? "supprimer         " : "retirer nos lignes"} ${o.fichier}`);
	}
	process.exit(0);
}

let choisis;
if (options.harnais) {
	const absents = options.harnais.filter((id) => !installes.some((h) => h.id === id));
	if (absents.length || !options.harnais.length) arreter(`Harnais non installé : ${absents.join(", ") || "(vide)"}`);
	choisis = installes.filter((h) => options.harnais.includes(h.id));
} else if (options.tous || !installes.length) choisis = installes;
else if (!process.stdin.isTTY) arreter("Pas de terminal interactif : utiliser --tous ou --harnais.");
else {
	choisis = await choisir("Harnais équipés", installes, "Désinstaller");
	if (!choisis.length) process.exit(0);
}

console.log();
let echecs = 0;
for (const { id, nom } of choisis) {
	try {
		const messages = desinstaller(id);
		console.log(`  ${nom} : retiré`);
		for (const m of messages) console.log(`    ${m}`);
	} catch (erreur) {
		echecs++;
		console.error(`  ${nom} : échec. ${erreur.message}`);
	}
}
if (!harnaisInstalles().length) {
	const messages = desinstallerMoteur();
	console.log("  Lecteur et sons : retirés");
	for (const m of messages) console.log(`    ${m}`);
}
console.log("\nRedémarrer les sessions ouvertes.");
process.exit(echecs ? 1 : 0);
