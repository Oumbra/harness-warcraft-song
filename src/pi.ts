// Installé par harness-warcraft-song : sons au début et à la fin du travail, commande /process-song.
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const SONG = join(homedir(), ".harness-warcraft-song", "song.mjs");

function jouer(evenement: "envoi" | "fin") {
	spawn("node", [SONG, "play", evenement], { detached: true, stdio: "ignore", windowsHide: true })
		.on("error", () => {})
		.unref();
}

export default function (pi: ExtensionAPI) {
	let enCours = false;

	pi.on("agent_start", () => {
		if (enCours) return; // reprise automatique ou message en file : même traitement
		enCours = true;
		jouer("envoi");
	});

	pi.on("agent_settled", (event) => {
		if (!enCours) return;
		enCours = false;
		if (!event.aborted) jouer("fin");
	});

	pi.on("session_start", () => {
		enCours = false;
	});

	pi.registerCommand("process-song", {
		description: "Active ou coupe les sons des harnais",
		handler: async (_args, ctx) => {
			const res = await pi.exec("node", [SONG, "toggle"]);
			if (res.code === 0) ctx.ui.notify(res.stdout.trim(), "info");
			else ctx.ui.notify(`Échec de la bascule des sons : ${res.stderr.trim()}`, "error");
		},
	});
}
