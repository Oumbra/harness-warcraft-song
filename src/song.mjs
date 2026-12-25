// Sons des harnais : joue un son, ou active et coupe l'ensemble. Copié par l'installateur dans
// ~/.harness-warcraft-song. Usage : node song.mjs play start|end | toggle | on | off | status | test
// `--harness <nom>` limite l'action à un harnais ; sans lui, elle vaut pour tous.
// `toggle … status` affiche l'état sans rien changer : c'est `/process-song status` dans les harnais.
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const DRAPEAU = join(ICI, "desactive"); // coupe tous les harnais ; desactive-<nom> n'en coupe qu'un
const JOURNAL = process.env.HARNESS_SONG_JOURNAL; // tests : écrit l'évènement au lieu de jouer

function choisirSon(evenement) {
	const sons = readdirSync(join(ICI, "sons")).filter((f) => f.startsWith(`${evenement}-`) && f.endsWith(".wav"));
	return sons.length ? join(ICI, "sons", sons[Math.floor(Math.random() * sons.length)]) : null;
}

function dansLePath(commande) {
	return (process.env.PATH ?? "").split(delimiter).some((d) => d && existsSync(join(d, commande)));
}

function lecteur(fichier) {
	if (process.platform === "win32") {
		const chemin = fichier.replaceAll("'", "''");
		const script = `(New-Object System.Media.SoundPlayer '${chemin}').PlaySync()`;
		return ["powershell.exe", ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script]];
	}
	const candidats = [
		'afplay "$1"',
		'pw-play "$1"',
		'paplay "$1"',
		'aplay -q "$1"',
		'ffplay -nodisp -autoexit -loglevel quiet "$1"',
		'mpv --no-video --really-quiet "$1"',
	].filter((ligne) => dansLePath(ligne.split(" ")[0]));
	// Un lecteur présent peut échouer (serveur de son absent) : le suivant prend le relais.
	return candidats.length ? ["sh", ["-c", candidats.join(" || "), "sh", fichier]] : null;
}

function jouer(evenement, attendre = false) {
	if (estCoupe(harnais)) return;
	const son = choisirSon(evenement);
	if (!son) return;
	const choix = JOURNAL ? [process.execPath, [fileURLToPath(import.meta.url), "_journal", evenement]] : lecteur(son);
	if (!choix) {
		if (attendre) console.error("Aucun lecteur audio trouvé (pw-play, paplay, aplay, ffplay ou mpv).");
		return;
	}
	if (attendre) {
		const { status } = spawnSync(...choix, { stdio: ["ignore", "ignore", "inherit"], windowsHide: true });
		if (status !== 0) console.error(`Lecture impossible : ${son}`);
		return;
	}
	// Processus détaché : le harnais n'attend jamais la fin du son.
	// Windows : détaché, donc sans console, powershell.exe sort aussitôt sans jouer. Un node détaché le lance.
	const relais = process.platform === "win32" && !JOURNAL;
	const commande = relais ? [process.execPath, [fileURLToPath(import.meta.url), "_relay", son]] : choix;
	spawn(...commande, { detached: true, stdio: "ignore", windowsHide: true })
		.on("error", () => {})
		.unref();
}

const drapeauDe = (nom) => `${DRAPEAU}-${nom}`;
const estCoupe = (nom) => existsSync(DRAPEAU) || (nom !== null && existsSync(drapeauDe(nom)));
const coupes = () => readdirSync(ICI).filter((f) => f.startsWith("desactive-")).map((f) => f.slice("desactive-".length)).sort();

function installes() {
	try {
		return Object.keys(JSON.parse(readFileSync(join(ICI, "installation.json"), "utf8")).harnais).filter((nom) => nom !== "moteur");
	} catch {
		return [];
	}
}

/** `nom` : un harnais, ou null pour tous. */
function regler(actif, nom) {
	if (nom === null) {
		for (const n of coupes()) rmSync(drapeauDe(n), { force: true });
		if (actif) rmSync(DRAPEAU, { force: true });
		else writeFileSync(DRAPEAU, "");
	} else if (!actif) {
		if (!existsSync(DRAPEAU)) writeFileSync(drapeauDe(nom), "");
	} else {
		if (existsSync(DRAPEAU)) {
			// Tout était coupé : seul ce harnais est réactivé, les autres restent coupés.
			for (const n of installes()) writeFileSync(drapeauDe(n), "");
			rmSync(DRAPEAU);
		}
		rmSync(drapeauDe(nom), { force: true });
	}
	return `Sons ${actif ? "activés" : "coupés"} pour ${nom ?? "tous les harnais"}`;
}

/** Pour tous : coupe s'il reste un harnais actif, sinon réactive tout. */
function basculer(nom) {
	const noms = installes();
	const coupe = nom !== null ? estCoupe(nom) : estCoupe(null) || (noms.length > 0 && noms.every(estCoupe));
	return regler(coupe, nom);
}

/** `nom` : un harnais, ou null pour tous. */
function etat(nom) {
	if (nom !== null) return `Sons ${estCoupe(nom) ? "coupés" : "activés"} pour ${nom}`;
	const noms = installes();
	if (existsSync(DRAPEAU) || (noms.length && noms.every(estCoupe))) return "Sons coupés";
	return coupes().length ? `Sons activés, sauf pour : ${coupes().join(", ")}` : "Sons activés";
}

// Codex : `$process-song` (ou `$process-song status`) est traité ici, sans appel au modèle et hors du bac à sable.
function reponseInterceptee() {
	try {
		const trouve = JSON.parse(readFileSync(0, "utf8")).prompt.trim().match(/^[$/]process-song(\s+status)?$/);
		return trouve && (trouve[1] ? etat(harnais) : basculer(harnais));
	} catch {
		return null;
	}
}

function usage() {
	console.error("Usage : node song.mjs play start|end | toggle | on | off | status | test [--harness <nom>]");
	process.exit(1);
}

const args = process.argv.slice(2).filter((a) => a.trim()); // argument vide : commande tapée sans « status »
let harnais = null;
const position = args.indexOf("--harness");
if (position >= 0) {
	harnais = args.splice(position, 2)[1] ?? "";
	if (!/^[a-z]+$/.test(harnais)) usage();
}
let [action = "status", evenement, option] = args;
if (["toggle", "on", "off", "status"].includes(action) && evenement !== undefined) {
	if (action !== "toggle" || evenement.trim() !== "status" || option !== undefined) usage(); // faute de frappe : ne rien basculer
	action = "status";
}
switch (action) {
	case "play":
		if (evenement !== "start" && evenement !== "end") process.exit(1);
		if (option === "--intercept") {
			const reponse = reponseInterceptee();
			if (reponse) {
				console.log(JSON.stringify({ decision: "block", reason: reponse }));
				break;
			}
		}
		try {
			jouer(evenement);
		} catch {} // un son manquant ne doit jamais gêner le harnais
		break;
	case "toggle":
		console.log(basculer(harnais));
		break;
	case "on":
	case "off":
		console.log(regler(action === "on", harnais));
		break;
	case "status":
		console.log(etat(harnais));
		break;
	case "test":
		console.log(etat(harnais));
		jouer("start", true);
		jouer("end", true);
		break;
	case "_relay":
		spawnSync(...lecteur(evenement), { stdio: "ignore", windowsHide: true });
		break;
	case "_journal":
		// Écrit après un délai : prouve que le processus détaché survit à la fin du hook.
		setTimeout(() => appendFileSync(JOURNAL, `${evenement}\n`), 1000);
		break;
	default:
		usage();
}
