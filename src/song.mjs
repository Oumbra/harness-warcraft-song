// Sons des harnais : joue un son, ou active et coupe l'ensemble. Copié par l'installateur dans
// ~/.harness-warcraft-song. Usage : node song.mjs play start|end | toggle | on | off | status | test
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
const DRAPEAU = join(ICI, "desactive");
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
	if (existsSync(DRAPEAU)) return;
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

function regler(actif) {
	if (actif) rmSync(DRAPEAU, { force: true });
	else writeFileSync(DRAPEAU, "");
	return etat();
}

function etat() {
	return existsSync(DRAPEAU) ? "Sons coupés" : "Sons activés";
}

// Codex : `$process-song` est traité ici, sans appel au modèle et hors du bac à sable.
function estBascule() {
	try {
		return /^[$/]process-song$/.test(JSON.parse(readFileSync(0, "utf8")).prompt.trim());
	} catch {
		return false;
	}
}

const [action = "status", evenement, option] = process.argv.slice(2);
switch (action) {
	case "play":
		if (evenement !== "start" && evenement !== "end") process.exit(1);
		if (option === "--intercept" && estBascule()) {
			console.log(JSON.stringify({ decision: "block", reason: regler(existsSync(DRAPEAU)) }));
			break;
		}
		try {
			jouer(evenement);
		} catch {} // un son manquant ne doit jamais gêner le harnais
		break;
	case "toggle":
		console.log(regler(existsSync(DRAPEAU)));
		break;
	case "on":
	case "off":
		console.log(regler(action === "on"));
		break;
	case "status":
		console.log(etat());
		break;
	case "test":
		console.log(etat());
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
		console.error("Usage : node song.mjs play start|end | toggle | on | off | status | test");
		process.exit(1);
}
