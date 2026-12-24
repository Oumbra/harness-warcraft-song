// Modifications de fichiers de configuration : jamais d'écrasement de ce qui appartient à l'utilisateur.
// Chaque modification est notée dans `releve`, que la désinstallation rejoue à l'envers (voir registre.mjs).
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const MARQUE = "harness-warcraft-song";
const ANCIEN = ".sons-harnais"; // première version du système, remplacée par ce projet
const DEBUT = `# >>> ${MARQUE} >>>`;
const FIN = `# <<< ${MARQUE} <<<`;

/** Ce que l'installation en cours a fait : opérations sur les fichiers et dossiers créés. */
export const releve = { operations: [], dossiers: [] };

const estANous = (texte) => texte.includes(MARQUE) || texte.includes(ANCIEN);
export const lire = (f) => (existsSync(f) ? readFileSync(f, "utf8") : "");
export const empreinte = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
export const copieDe = (f) => `${f}.avant-${MARQUE}`;

export function creerDossier(dossier) {
	if (existsSync(dossier)) return;
	creerDossier(dirname(dossier));
	mkdirSync(dossier);
	releve.dossiers.push(dossier);
}

/** Modifie un fichier de l'utilisateur, avec une copie de l'original à la première modification. */
function modifier(fichier, contenu, operation) {
	const cree = !existsSync(fichier);
	let copie = false;
	if (cree) creerDossier(dirname(fichier));
	else if (lire(fichier) !== contenu && !existsSync(copieDe(fichier))) {
		copyFileSync(fichier, copieDe(fichier));
		copie = true;
	}
	if (cree || lire(fichier) !== contenu) writeFileSync(fichier, contenu);
	releve.operations.push({ ...operation, fichier, cree, copie });
}

/** Fichier entièrement géré par ce projet. */
export function deposer(fichier, contenu) {
	if (existsSync(fichier) && !estANous(lire(fichier))) throw new Error(`${fichier} existe déjà et n'est pas à nous`);
	creerDossier(dirname(fichier));
	writeFileSync(fichier, contenu);
	releve.operations.push({ type: "depot", fichier, empreinte: empreinte(fichier) });
}

/** Fichier de la première version du système. */
export function retirerAncien(fichier) {
	if (lire(fichier).includes(ANCIEN)) rmSync(fichier);
}

function lireJson(fichier) {
	const texte = lire(fichier).replace(/^\uFEFF/, "");
	if (!texte.trim()) return { donnees: {}, retrait: 2 };
	try {
		return { donnees: JSON.parse(texte), retrait: texte.match(/^([ \t]+)"/m)?.[1] ?? 2 };
	} catch {
		throw new Error(`${fichier} n'est pas du JSON strict (commentaires ?) : à modifier à la main, voir README.md`);
	}
}

const signature = (hook) => [hook.command, ...(hook.args ?? [])].join(" ");

/** Retire les hooks dont la signature répond au critère, et les groupes ainsi vidés. */
function filtrerHooks(donnees, aRetirer) {
	for (const [evenement, groupes] of Object.entries(donnees.hooks ?? {})) {
		if (!Array.isArray(groupes)) continue;
		const restants = groupes.flatMap((g) => {
			if (!g.hooks?.some((h) => aRetirer(signature(h)))) return [g];
			const hooks = g.hooks.filter((h) => !aRetirer(signature(h)));
			return hooks.length ? [{ ...g, hooks }] : [];
		});
		if (restants.length || !groupes.length) donnees.hooks[evenement] = restants;
		else delete donnees.hooks[evenement];
	}
}

const texteJson = (donnees, retrait) => `${JSON.stringify(donnees, null, retrait)}\n`;

/** Hooks au format Claude Code (Claude Code, Codex, Qwen Code). `ajouts` : { Evenement: hook }. */
export function hooksJson(fichier, ajouts) {
	const { donnees, retrait } = lireJson(fichier);
	filtrerHooks(donnees, estANous);
	donnees.hooks ??= {};
	for (const [evenement, hook] of Object.entries(ajouts)) (donnees.hooks[evenement] ??= []).push({ hooks: [hook] });
	modifier(fichier, texteJson(donnees, retrait), { type: "hooks", signatures: Object.values(ajouts).map(signature) });
}

function sansBloc(texte) {
	const debut = texte.indexOf(DEBUT);
	const fin = texte.indexOf(FIN);
	return debut >= 0 && fin > debut ? texte.slice(0, debut) + texte.slice(fin + FIN.length).replace(/^\r?\n/, "") : texte;
}

/** Bloc balisé dans un fichier texte (crushrc, YAML). `interdit` : réglage de l'utilisateur incompatible. */
export function bloc(fichier, lignes, interdit) {
	const sans = sansBloc(lire(fichier));
	if (interdit?.test(sans)) throw new Error(`${fichier} contient déjà un réglage incompatible (${interdit.source})`);
	const base = sans && !sans.endsWith("\n") ? `${sans}\n` : sans;
	modifier(fichier, `${base}${[DEBUT, ...lignes, FIN].join("\n")}\n`, { type: "bloc" });
}

// Goose réécrit config.yaml : commentaires perdus, guillemets changés. On reconnaît notre commande à sa recette.
const COMMANDE_GOOSE = new RegExp(
	`^[ \\t]*- command: ["']?process-song["']?[ \\t]*\\r?\\n[ \\t]+recipe_path:.*${MARQUE}/process-song\\.yaml["']?[ \\t]*(\\r?\\n|$)`,
	"m",
);

/** Commande `/process-song` dans config.yaml de Goose. */
export function commandeGoose(fichier, recette) {
	let texte = lire(fichier).replace(COMMANDE_GOOSE, "");
	if (/^[ \t]*- command: ["']?process-song["']?[ \t]*\r?$/m.test(texte)) throw new Error(`${fichier} a déjà une commande process-song`);
	const cle = /^slash_commands:[ \t]*(\[\])?[ \t]*(\r?\n|$)/m;
	const retrait = texte.match(/^slash_commands:[ \t]*\r?\n([ \t]*)- /m)?.[1] ?? "";
	const element = `${retrait}- command: "process-song"\n${retrait}  recipe_path: "${recette}"\n`;
	if (cle.test(texte)) texte = texte.replace(cle, () => `slash_commands:\n${element}`);
	else if (/^slash_commands:/m.test(texte)) throw new Error(`${fichier} : slash_commands dans un format non géré`);
	else texte = `${texte}${texte && !texte.endsWith("\n") ? "\n" : ""}slash_commands:\n${element}`;
	modifier(fichier, texte, { type: "goose" });
}

/** Contenu du fichier une fois notre ajout retiré ; le reste est inchangé. */
export function sansNous({ type, fichier, signatures }) {
	const texte = lire(fichier);
	if (type === "bloc") return sansBloc(texte);
	if (type === "goose") {
		const sans = texte.replace(COMMANDE_GOOSE, "");
		return sans === texte ? texte : sans.replace(/^slash_commands:[ \t]*(\r?\n(?![ \t]*- )|(?![\s\S]))/m, "");
	}
	const { donnees, retrait } = lireJson(fichier);
	const avant = JSON.stringify(donnees);
	filtrerHooks(donnees, (s) => signatures.includes(s));
	if (JSON.stringify(donnees) === avant) return texte;
	if (!Object.keys(donnees.hooks).length) delete donnees.hooks;
	return texteJson(donnees, retrait);
}
