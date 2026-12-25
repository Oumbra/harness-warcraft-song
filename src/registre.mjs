// Registre de ce qui a été installé (~/.harness-warcraft-song/installation.json). La désinstallation ne
// touche qu'à ce qui y figure : ni détection, ni recherche de fichiers.
import { copyFileSync, existsSync, readdirSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { copieDe, creerDossier, empreinte, lire, releve, sansNous } from "./fichiers.mjs";
import { DESTINATION } from "./harnais.mjs";

const REGISTRE = join(DESTINATION, "installation.json");
const MOTEUR = "moteur"; // song.mjs et les sons, communs à tous les harnais

export function lireRegistre() {
	return existsSync(REGISTRE) ? JSON.parse(lire(REGISTRE)) : { harnais: {}, dossiers: [] };
}

const ecrireRegistre = (registre) => writeFileSync(REGISTRE, `${JSON.stringify(registre, null, 2)}\n`);

/** Ajoute au registre ce qui vient d'être fait pour ce harnais. */
export function noter(id) {
	const registre = lireRegistre();
	const connues = new Map((registre.harnais[id] ?? []).map((o) => [o.fichier, o]));
	for (const o of releve.operations) {
		const avant = connues.get(o.fichier);
		// Une réinstallation trouve le fichier déjà là : l'information d'origine reste la bonne.
		connues.set(o.fichier, avant ? { ...o, cree: avant.cree || o.cree, copie: avant.copie || o.copie } : o);
	}
	if (connues.size) registre.harnais[id] = [...connues.values()];
	registre.dossiers = [...new Set([...registre.dossiers, ...releve.dossiers])];
	releve.operations = [];
	releve.dossiers = [];
	ecrireRegistre(registre);
}

export function installerMoteur(racine) {
	const premiere = !existsSync(DESTINATION);
	creerDossier(join(DESTINATION, "sons"));
	const fichiers = [["src", "song.mjs"], ...readdirSync(join(racine, "sons")).map((nom) => ["sons", nom])];
	for (const [dossier, nom] of fichiers) {
		const cible = dossier === "src" ? join(DESTINATION, nom) : join(DESTINATION, dossier, nom);
		copyFileSync(join(racine, dossier, nom), cible);
		releve.operations.push({ type: "depot", fichier: cible, empreinte: empreinte(cible) });
	}
	// Reprend le réglage de la première version du système.
	if (premiere && existsSync(join(homedir(), ".sons-harnais", "desactive"))) writeFileSync(join(DESTINATION, "desactive"), "");
	noter(MOTEUR);
}

/** Annule une opération. Renvoie un message si quelque chose est laissé en place. */
function annuler(operation) {
	const { type, fichier, cree, copie } = operation;
	if (type === "depot") {
		if (!existsSync(fichier)) return null;
		if (empreinte(fichier) !== operation.empreinte) return `${fichier} : modifié depuis l'installation, laissé en place`;
		rmSync(fichier);
		return null;
	}
	if (existsSync(fichier)) {
		const reste = sansNous(operation);
		if (cree && ["", "{}"].includes(reste.trim())) rmSync(fichier);
		else if (reste !== lire(fichier)) writeFileSync(fichier, reste);
	}
	if (copie) rmSync(copieDe(fichier), { force: true });
	return null;
}

/** Supprime les dossiers créés par l'installation, s'ils sont vides. */
function supprimerDossiers(registre) {
	registre.dossiers = registre.dossiers
		.sort((a, b) => b.length - a.length)
		.filter((d) => {
			if (!existsSync(d)) return false;
			if (readdirSync(d).length) return true;
			rmdirSync(d);
			return false;
		});
}

/** Retire un harnais. Lève une erreur, registre intact, si un fichier ne peut pas être traité. */
export function desinstaller(id) {
	const registre = lireRegistre();
	const messages = registre.harnais[id].map(annuler).filter(Boolean);
	delete registre.harnais[id];
	rmSync(join(DESTINATION, `desactive-${id}`), { force: true });
	supprimerDossiers(registre);
	ecrireRegistre(registre);
	return messages;
}

export const harnaisInstalles = () => Object.keys(lireRegistre().harnais).filter((id) => id !== MOTEUR);

/** Retire le lecteur et les sons, une fois le dernier harnais retiré. */
export function desinstallerMoteur() {
	const registre = lireRegistre();
	const messages = (registre.harnais[MOTEUR] ?? []).map(annuler).filter(Boolean);
	for (const f of readdirSync(DESTINATION)) if (/^desactive(-[a-z]+)?$/.test(f)) rmSync(join(DESTINATION, f));
	rmSync(REGISTRE);
	supprimerDossiers(registre);
	if (existsSync(DESTINATION)) messages.push(`${DESTINATION} : contient des fichiers ajoutés ou modifiés, laissé en place`);
	return messages;
}
