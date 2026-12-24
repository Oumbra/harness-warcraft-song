#!/usr/bin/env node
// Installe les sons et la commande process-song dans les harnais choisis. Aucune dépendance.
// Retrait : uninstall.mjs.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DESTINATION, detecter, HARNAIS } from "./src/harnais.mjs";
import { installerMoteur, noter } from "./src/registre.mjs";
import { arreter, choisir } from "./src/saisie.mjs";

const RACINE = dirname(fileURLToPath(import.meta.url));
const AIDE = `Usage : install.sh | install.cmd [options]

Sans option : détecte les harnais présents et demande lesquels équiper.
  --tous               équipe tous les harnais détectés, sans question
  --harnais a,b        équipe ces harnais, même non détectés
  --liste              affiche les harnais et leur détection
  --aide               affiche ce texte

Pour retirer : uninstall.sh | uninstall.cmd

Harnais : ${HARNAIS.map((h) => h.id).join(", ")}`;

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

const etats = HARNAIS.map((h) => ({ ...h, raison: detecter(h) }));
if (options.liste) {
	for (const h of etats) console.log(`${h.id.padEnd(10)} ${h.raison ?? "non détecté"}`);
	process.exit(0);
}

let choisis;
const detectes = etats.filter((h) => h.raison);
if (options.harnais) {
	const inconnus = options.harnais.filter((id) => !etats.some((h) => h.id === id));
	if (inconnus.length || !options.harnais.length) arreter(`Harnais inconnu : ${inconnus.join(", ") || "(vide)"}\n\n${AIDE}`);
	choisis = etats.filter((h) => options.harnais.includes(h.id));
} else if (!detectes.length) arreter("Aucun harnais détecté. Pour forcer : --harnais <nom>.");
else if (options.tous) choisis = detectes;
else if (!process.stdin.isTTY) arreter("Pas de terminal interactif : utiliser --tous ou --harnais.");
else choisis = await choisir("Harnais détectés", detectes.map((h) => ({ ...h, detail: h.raison })), "Équiper");
if (!choisis.length) process.exit(0);

installerMoteur(RACINE);
console.log();
let echecs = 0;
for (const h of choisis) {
	try {
		h.installer();
		console.log(`  ${h.nom} : installé. Activer ou couper : ${h.usage}`);
		if (h.note) console.log(`    À savoir : ${h.note}.`);
	} catch (erreur) {
		echecs++;
		console.error(`  ${h.nom} : échec. ${erreur.message}`);
	} finally {
		noter(h.id); // même après un échec : ce qui a été fait doit pouvoir être retiré
	}
}
console.log(`\nRedémarrer les sessions ouvertes. Tester le son : node "${join(DESTINATION, "song.mjs")}" test`);
process.exit(echecs ? 1 : 0);
