// Questions et messages communs à l'installation et au retrait.
import { createInterface } from "node:readline/promises";

export function arreter(message) {
	console.error(message);
	process.exit(1);
}

/** `candidats` : { nom, detail }. Renvoie ceux choisis, [] si l'utilisateur quitte. */
export async function choisir(titre, candidats, verbe) {
	console.log(`\n${titre} :\n`);
	candidats.forEach((c, i) => console.log(`  ${i + 1}. ${c.nom.padEnd(12)} (${c.detail})`));
	const terminal = createInterface({ input: process.stdin, output: process.stdout });
	try {
		for (;;) {
			const saisie = (await terminal.question(`\n${verbe} lesquels ? Numéros séparés par des virgules, t = tous, q = quitter : `)).trim().toLowerCase();
			if (saisie === "q") return [];
			if (saisie === "t") return candidats;
			const numeros = saisie.split(/[\s,;]+/).filter(Boolean).map(Number);
			if (numeros.length && numeros.every((n) => candidats[n - 1])) return [...new Set(numeros)].map((n) => candidats[n - 1]);
			console.log("Saisie non comprise.");
		}
	} finally {
		terminal.close();
	}
}
