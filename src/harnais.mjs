// Un harnais = comment le détecter, y brancher les sons et la commande.
// Le retrait est générique : voir registre.mjs.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { bloc, commandeGoose, deposer, hooksJson, MARQUE, retirerAncien } from "./fichiers.mjs";

const ICI = dirname(fileURLToPath(import.meta.url));
const windows = process.platform === "win32";
const MAISON = homedir();
export const DESTINATION = join(MAISON, `.${MARQUE}`);

// Barres obliques et guillemets doubles : même ligne valable dans sh, cmd et PowerShell.
const SONG = `node "${join(DESTINATION, "song.mjs").replaceAll("\\", "/")}"`;
const envoi = (id) => `${SONG} play start --harness ${id}`;
const fin = (id) => `${SONG} play end --harness ${id}`;
const bascule = (id) => `${SONG} toggle --harness ${id}`;

const config = process.env.XDG_CONFIG_HOME || join(MAISON, ".config");
const claude = process.env.CLAUDE_CONFIG_DIR || join(MAISON, ".claude");
const pi = process.env.PI_CODING_AGENT_DIR || join(MAISON, ".pi", "agent");
const codex = process.env.CODEX_HOME || join(MAISON, ".codex");
const copilot = process.env.COPILOT_HOME || join(MAISON, ".copilot");
const qwen = join(MAISON, ".qwen");
const goose = windows ? join(process.env.APPDATA ?? MAISON, "Block", "goose", "config") : join(config, "goose");
const greffonGoose = join(MAISON, ".agents", "plugins", MARQUE);
const aider = join(MAISON, ".aider.conf.yml");

const DESCRIPTION = "Active ou coupe les sons de ce harnais (avec status, affiche seulement leur état)";
const CONSIGNE = "Réponds uniquement par le résultat, en une ligne.";

const texteSkill = (entete, corps) => `---
name: process-song
description: ${DESCRIPTION}
${entete}---

<!-- Installé par ${MARQUE} -->
${corps}
`;
// Le modèle lance la commande lui-même, là où le harnais ne sait pas l'exécuter avant l'envoi.
const ETAT = "Si l'utilisateur a écrit « status » après le nom de la commande, ajoute ` status` à la fin de la ligne.";
const skillModele = (id, entete = "") =>
	texteSkill(
		entete,
		`Lance exactement cette commande, une seule fois, sans rien faire d'autre :\n\n\`${bascule(id)}\`\n\n${ETAT}\n\n${CONSIGNE}`,
	);
const deja = (injection) =>
	`La commande vient d'être exécutée. Résultat :\n\n${injection}\n\n${CONSIGNE} N'appelle aucun outil et ne la relance pas.`;
const commandeMd = (injection) => `---\ndescription: ${DESCRIPTION}\n---\n\n<!-- Installé par ${MARQUE} -->\n${deja(injection)}\n`;
const source = (nom) => readFileSync(join(ICI, nom), "utf8");
const json = (objet) => `${JSON.stringify(objet, null, 2)}\n`;

export const HARNAIS = [
	{
		id: "claude",
		nom: "Claude Code",
		commandes: ["claude"],
		dossier: claude,
		usage: "/process-song",
		installer() {
			const hook = (command) => ({ type: "command", command, async: true });
			hooksJson(join(claude, "settings.json"), { UserPromptSubmit: hook(envoi("claude")), Stop: hook(fin("claude")) });
			deposer(
				join(claude, "skills", "process-song", "SKILL.md"),
				texteSkill(
					`argument-hint: "[status]"\ndisable-model-invocation: true\nallowed-tools: Bash(${bascule("claude")}:*)\n`,
					deja(`!\`${bascule("claude")} "$ARGUMENTS"\``),
				),
			);
		},
	},
	{
		id: "pi",
		nom: "Pi",
		commandes: ["pi"],
		dossier: pi,
		usage: "/process-song",
		installer() {
			deposer(join(pi, "extensions", `${MARQUE}.ts`), source("pi.ts"));
			retirerAncien(join(pi, "extensions", "sons.ts")); // ancienne version
		},
	},
	{
		id: "opencode",
		nom: "OpenCode",
		commandes: ["opencode"],
		dossier: join(config, "opencode"),
		usage: "/process-song",
		installer() {
			deposer(join(config, "opencode", "plugins", `${MARQUE}.js`), source("opencode.js"));
			deposer(join(config, "opencode", "commands", "process-song.md"), commandeMd(`!\`${bascule("opencode")} "$ARGUMENTS"\``));
			retirerAncien(join(config, "opencode", "plugins", "sons.js")); // ancienne version
		},
	},
	{
		id: "codex",
		nom: "Codex CLI",
		commandes: ["codex"],
		dossier: codex,
		usage: "$process-song",
		note: "au prochain lancement, ouvrir /hooks et approuver les deux hooks : Codex les ignore sinon",
		installer() {
			hooksJson(join(codex, "hooks.json"), {
				UserPromptSubmit: { type: "command", command: `${envoi("codex")} --intercept`, timeout: 10 },
				Stop: { type: "command", command: fin("codex"), timeout: 10 },
			});
			deposer(join(codex, "skills", "process-song", "SKILL.md"), skillModele("codex"));
		},
	},
	{
		id: "copilot",
		nom: "Copilot CLI",
		commandes: ["copilot"],
		dossier: copilot,
		usage: "/process-song",
		installer() {
			const hook = (command) => [{ type: "command", command, timeoutSec: 10 }];
			deposer(
				join(copilot, "hooks", `${MARQUE}.json`),
				json({ version: 1, hooks: { userPromptSubmitted: hook(envoi("copilot")), agentStop: hook(fin("copilot")) } }),
			);
			deposer(join(copilot, "skills", "process-song", "SKILL.md"), skillModele("copilot"));
		},
	},
	{
		id: "qwen",
		nom: "Qwen Code",
		commandes: ["qwen"],
		dossier: qwen,
		usage: "/process-song",
		installer() {
			// Forme sans shell (args) : sous Windows, Qwen transmet mal les guillemets à cmd.
			const hook = (evenement) => ({
				type: "command",
				command: "node",
				args: [join(DESTINATION, "song.mjs"), "play", evenement, "--harness", "qwen"],
				async: true,
				timeout: 10,
			});
			hooksJson(join(qwen, "settings.json"), { UserPromptSubmit: hook("start"), Stop: hook("end") });
			deposer(join(qwen, "commands", "process-song.md"), commandeMd(`!{${bascule("qwen")} {{args}}}`));
		},
	},
	{
		id: "goose",
		nom: "Goose",
		commandes: ["goose"],
		dossier: goose,
		usage: "/process-song",
		installer() {
			const hook = (command) => [{ hooks: [{ type: "command", command, timeout: 10 }] }];
			deposer(
				join(greffonGoose, "plugin.json"),
				json({ name: MARQUE, version: "1.0.0", description: "Sons au début et à la fin du travail" }),
			);
			deposer(join(greffonGoose, "hooks", "hooks.json"), json({ hooks: { UserPromptSubmit: hook(envoi("goose")), Stop: hook(fin("goose")) } }));
			const recette = join(greffonGoose, "process-song.yaml");
			deposer(
				recette,
				[
					'version: "1.0.0"',
					'title: "process-song"',
					`description: "${DESCRIPTION}"`,
					"prompt: |",
					"  Lance exactement cette commande, une seule fois, sans rien faire d'autre :",
					`  ${bascule("goose")}`,
					`  ${ETAT}`,
					`  ${CONSIGNE}`,
					"",
				].join("\n"),
			);
			commandeGoose(join(goose, "config.yaml"), recette.replaceAll("\\", "/"));
		},
	},
	{
		id: "crush",
		nom: "Crush",
		commandes: ["crush"],
		dossier: join(config, "crush"),
		usage: "ctrl+p puis user:process-song",
		installer() {
			bloc(join(config, "crush", "crushrc"), [
				`hook add TurnStart --command '${envoi("crush")}' --name "${MARQUE}-start" --timeout 10`,
				`hook add TurnEnd --command '${fin("crush")}' --name "${MARQUE}-end" --timeout 10`,
			]);
			deposer(
				join(config, "crush", "skills", "process-song", "SKILL.md"),
				skillModele("crush", "user-invocable: true\ndisable-model-invocation: true\n"),
			);
		},
	},
	{
		id: "aider",
		nom: "Aider",
		commandes: ["aider"],
		fichier: aider,
		usage: `!${bascule("aider")}`,
		note: "son de fin seulement : Aider n'a ni hook à l'envoi, ni commande personnalisée",
		installer() {
			bloc(aider, ["notifications: true", `notifications-command: '${fin("aider")}'`], /^notifications([-_]command)?:/m);
		},
	},
];

/** Raison de la détection, ou null si le harnais semble absent. */
export function detecter({ commandes, dossier, fichier }) {
	const extensions = windows ? [".exe", ".cmd", ".bat", ".ps1", ""] : [""];
	// Sous WSL, le PATH contient aussi les programmes de Windows, dont la configuration est ailleurs.
	const dossiers = (process.env.PATH ?? "").split(delimiter).filter((d) => d && (windows || !/^\/mnt\/[a-z]\//.test(d)));
	for (const c of commandes) if (dossiers.some((d) => extensions.some((e) => existsSync(join(d, c + e))))) return `commande ${c}`;
	const trace = dossier ?? fichier;
	return existsSync(trace) ? `configuration ${trace}` : null;
}
