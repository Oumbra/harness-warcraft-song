// Installé par harness-warcraft-song : sons au début et à la fin du travail de la session principale.
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

const SONG = join(homedir(), ".harness-warcraft-song", "song.mjs");

function jouer(evenement) {
	spawn("node", [SONG, "play", evenement, "--harness", "opencode"], { detached: true, stdio: "ignore", windowsHide: true })
		.on("error", () => {})
		.unref();
}

export const HarnessWarcraftSong = async ({ client }) => {
	const enCours = new Set(); // sessions principales qui travaillent
	const estPrincipale = async (id) => {
		try {
			const res = await client.session.get({ path: { id } });
			return !(res?.data ?? res)?.parentID;
		} catch {
			return true;
		}
	};

	return {
		"chat.message": async (input) => {
			const id = input?.sessionID;
			if (!id || enCours.has(id) || !(await estPrincipale(id))) return;
			enCours.add(id);
			jouer("start");
		},
		event: async ({ event }) => {
			if (event.type === "session.idle" && enCours.delete(event.properties?.sessionID)) jouer("end");
		},
	};
};
