// node --test    (dossier utilisateur factice, aucun harnais requis, aucun son joué)
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const RACINE = dirname(dirname(fileURLToPath(import.meta.url)));
const TOUS = "claude,pi,opencode,codex,copilot,qwen,goose,crush,aider";
const dossiers = [];
let maison;

beforeEach(() => {
	maison = mkdtempSync(join(tmpdir(), "song test ")); // espaces volontaires
	dossiers.push(maison);
});
after(() => dossiers.forEach((d) => rmSync(d, { recursive: true, force: true })));

function lancer(script, args, options = {}) {
	const env = { ...process.env, HOME: maison, USERPROFILE: maison, APPDATA: join(maison, "AppData") };
	for (const v of ["XDG_CONFIG_HOME", "CLAUDE_CONFIG_DIR", "CODEX_HOME", "COPILOT_HOME", "PI_CODING_AGENT_DIR"]) delete env[v];
	return spawnSync(process.execPath, [script, ...args], { env: { ...env, ...options.env }, encoding: "utf8", input: options.entree ?? "" });
}
const installer = (...args) => lancer(join(RACINE, "install.mjs"), args);
const retirer = (...args) => lancer(join(RACINE, "uninstall.mjs"), args);
const song = (args, options) => lancer(join(maison, ".harness-warcraft-song", "song.mjs"), args, options);
const chemin = (...p) => join(maison, ...p);
const lire = (...p) => readFileSync(chemin(...p), "utf8");
const poser = (contenu, ...p) => {
	mkdirSync(dirname(chemin(...p)), { recursive: true });
	writeFileSync(chemin(...p), contenu);
};
const goose = process.platform === "win32" ? ["AppData", "Block", "goose", "config", "config.yaml"] : [".config", "goose", "config.yaml"];
const contenu = () =>
	Object.fromEntries(
		readdirSync(maison, { recursive: true, withFileTypes: true })
			.filter((f) => f.isFile() && !f.name.endsWith(".wav"))
			.map((f) => [join(f.parentPath ?? f.path, f.name), readFileSync(join(f.parentPath ?? f.path, f.name), "utf8")]),
	);

test("réinstaller ne change rien", () => {
	assert.equal(installer("--harness", TOUS).status, 0);
	const avant = contenu();
	assert.equal(installer("--harness", TOUS).status, 0);
	assert.deepEqual(contenu(), avant);
});

test("désinstaller rend la configuration de l'utilisateur", () => {
	const claude = `${JSON.stringify({ model: "x", hooks: { Stop: [{ hooks: [{ type: "command", command: "autre" }] }] } }, null, 2)}\n`;
	const yaml = 'GOOSE_MODEL: x\nslash_commands:\n  - command: "autre"\n    recipe_path: "/r.yaml"\nfin: 1\n';
	poser(claude, ".claude", "settings.json");
	poser(yaml, ...goose);
	poser("option debug true\n", ".config", "crush", "crushrc");
	poser("dark-mode: true\n", ".aider.conf.yml");
	const avant = contenu();
	const racine = readdirSync(maison).sort();
	assert.equal(installer("--harness", TOUS).status, 0);
	assert.equal(installer("--harness", TOUS).status, 0); // une réinstallation ne doit pas fausser le registre
	assert.match(lire(...goose), /slash_commands:\n {2}- command: "process-song"\n {4}recipe_path: .*\n {2}- command: "autre"/);
	assert.equal(JSON.parse(lire(".claude", "settings.json")).hooks.Stop.length, 2);

	assert.equal(retirer("--all").status, 0);
	assert.deepEqual(contenu(), avant); // ni reste, ni copie de sauvegarde
	assert.deepEqual(readdirSync(maison).sort(), racine);
});

test("retire la commande de Goose après réécriture du fichier sans guillemets", () => {
	installer("--harness", "goose");
	poser(`${lire(...goose).replaceAll('"', "")}autre: 1\n`, ...goose);
	retirer("--all");
	assert.equal(lire(...goose), "autre: 1\n");
});

test("remplace la première version du système", () => {
	const hook = (command) => ({ hooks: [{ type: "command", command }] });
	poser(JSON.stringify({ hooks: { Stop: [hook("x/.sons-harnais/jouer.ps1 fin")] } }), ".claude", "settings.json");
	poser("// .sons-harnais", ".pi", "agent", "extensions", "sons.ts");
	poser("", ".sons-harnais", "desactive");
	installer("--harness", "claude,pi");
	assert.doesNotMatch(lire(".claude", "settings.json"), /sons-harnais/);
	assert.ok(!existsSync(chemin(".pi", "agent", "extensions", "sons.ts")));
	assert.equal(song(["status"]).stdout.trim(), "Sons coupés");
});

test("refuse d'abîmer ce qui ne lui appartient pas", () => {
	poser("// commentaire\n{}", ".qwen", "settings.json");
	poser("à moi", ".codex", "skills", "process-song", "SKILL.md");
	poser("notifications: false\n", ".aider.conf.yml");
	const res = installer("--harness", "qwen,codex,aider,copilot");
	assert.equal(res.status, 1);
	assert.equal(lire(".qwen", "settings.json"), "// commentaire\n{}");
	assert.equal(lire(".codex", "skills", "process-song", "SKILL.md"), "à moi");
	assert.equal(lire(".aider.conf.yml"), "notifications: false\n");
	assert.match(res.stdout, /Copilot CLI : installé/);
});

test("bascule, interception Codex et lecture", async () => {
	installer("--harness", "codex");
	const journal = chemin("journal");
	const env = { HARNESS_SONG_JOURNAL: journal };
	const intercepter = (prompt) => song(["play", "start", "--harness", "codex", "--intercept"], { env, entree: JSON.stringify({ prompt }) }).stdout;

	assert.equal(song(["toggle", "--harness", "codex"]).stdout.trim(), "Sons coupés pour codex");
	song(["play", "end", "--harness", "codex"], { env });
	assert.deepEqual(JSON.parse(intercepter("$process-song")), { decision: "block", reason: "Sons activés pour codex" });
	assert.equal(JSON.parse(intercepter("$process-song status")).reason, "Sons activés pour codex");
	assert.equal(intercepter("bonjour"), "");
	await new Promise((ok) => setTimeout(ok, 2500));
	assert.equal(readFileSync(journal, "utf8"), "start\n"); // rien pendant la coupure
});

test("réglage par harnais", async () => {
	installer("--harness", "claude,pi,codex");
	const dire = (...args) => song(args).stdout.trim();
	const journal = chemin("journal");
	const env = { HARNESS_SONG_JOURNAL: journal };

	assert.equal(dire("toggle", "--harness", "pi", ""), "Sons coupés pour pi"); // "" : commande tapée sans argument
	assert.equal(dire("status"), "Sons activés, sauf pour : pi");
	song(["play", "start", "--harness", "pi"], { env });
	song(["play", "end", "--harness", "claude"], { env });

	// Un seul harnais réactivé quand tout est coupé : les autres restent coupés.
	assert.equal(dire("toggle", "--harness", "pi", "status"), "Sons coupés pour pi");
	assert.equal(dire("toggle", "--harness", "claude", "status"), "Sons activés pour claude");
	assert.equal(dire("off"), "Sons coupés pour tous les harnais");
	assert.equal(dire("status"), "Sons coupés");
	assert.equal(dire("toggle", "--harness", "pi"), "Sons activés pour pi");
	assert.equal(dire("status"), "Sons activés, sauf pour : claude, codex");

	// Tous coupés un par un : la bascule générale réactive tout.
	dire("off", "--harness", "pi");
	assert.equal(dire("toggle", "--harness", "pi", "status"), "Sons coupés pour pi");
	assert.equal(dire("status"), "Sons coupés");
	assert.equal(dire("toggle"), "Sons activés pour tous les harnais");
	assert.equal(dire("status"), "Sons activés");

	for (const args of [["toggle", "all"], ["toggle", "--harness", "pi", "statu"], ["off", "status"], ["toggle", "--harness"], ["toggle", "--harness", "../x"]]) assert.equal(song(args).status, 1);
	assert.equal(dire("status"), "Sons activés");
	await new Promise((ok) => setTimeout(ok, 2500));
	assert.equal(readFileSync(journal, "utf8"), "end\n");
});

test("chaque harnais transmet son nom", () => {
	installer("--harness", TOUS);
	const fichiers = Object.entries(contenu()).filter(([f]) => !/song\.mjs$|installation\.json$/.test(f));
	const tout = fichiers.map(([, texte]) => texte).join("\n");
	for (const id of TOUS.split(",")) assert.match(tout, new RegExp(`--harness"?,?\\s*"?${id}\\b`));
	assert.doesNotMatch(tout, /song\.mjs\\?" (play (start|end)|toggle)(?! --harness)/);
});

test("profil vierge : aucun fichier ni dossier ne subsiste", () => {
	installer("--harness", TOUS);
	song(["off", "--harness", "pi"]);
	song(["off", "--harness", "claude"]);
	assert.equal(retirer("--all").status, 0);
	assert.deepEqual(readdirSync(maison), []);
	assert.match(retirer("--all").stdout, /Rien à retirer/);
});

test("garde ce que l'utilisateur a ajouté ou modifié après l'installation", () => {
	installer("--harness", "claude,pi,goose");
	const reglages = JSON.parse(lire(".claude", "settings.json"));
	reglages.model = "x";
	reglages.hooks.Stop[0].hooks.push({ type: "command", command: "echo harness-warcraft-song .sons-harnais" });
	poser(JSON.stringify(reglages), ".claude", "settings.json");
	poser("modifié", ".pi", "agent", "extensions", "harness-warcraft-song.ts");
	poser("à moi", ".agents", "plugins", "harness-warcraft-song", "notes.txt");
	poser("à moi", ".harness-warcraft-song", "sons", "start-perso.wav");
	const res = retirer("--all");
	assert.equal(res.status, 0);
	assert.match(res.stdout, /modifié depuis l'installation/);
	assert.deepEqual(JSON.parse(lire(".claude", "settings.json")), {
		hooks: { Stop: [{ hooks: [{ type: "command", command: "echo harness-warcraft-song .sons-harnais" }] }] },
		model: "x",
	});
	assert.equal(lire(".pi", "agent", "extensions", "harness-warcraft-song.ts"), "modifié");
	assert.equal(lire(".agents", "plugins", "harness-warcraft-song", "notes.txt"), "à moi");
	assert.deepEqual(readdirSync(chemin(".harness-warcraft-song"), { recursive: true }).sort(), ["sons", join("sons", "start-perso.wav")]);
});

test("retrait partiel : les autres harnais et le lecteur restent", () => {
	installer("--harness", "claude,copilot");
	const liste = retirer("--list").stdout;
	assert.match(liste, /settings\.json/);
	assert.equal(retirer("--harness", "claude").status, 0);
	assert.ok(!existsSync(chemin(".claude")));
	assert.ok(existsSync(chemin(".copilot", "hooks", "harness-warcraft-song.json")));
	assert.equal(song(["status"]).status, 0);
	assert.equal(retirer("--harness", "claude").status, 1);
});

test("refuse une commande process-song de l'utilisateur dans Goose", () => {
	const yaml = "slash_commands:\n- command: process-song\n  recipe_path: /x/perso.yaml\n";
	poser(yaml, ...goose);
	assert.equal(installer("--harness", "goose").status, 1);
	assert.equal(retirer("--all").status, 0);
	assert.equal(lire(...goose), yaml);
	assert.ok(!existsSync(chemin(".agents")));
});
