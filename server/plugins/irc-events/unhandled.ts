import {IrcEventHandler} from "../../client";

import Msg from "../../models/msg";
import Chan from "../../models/chan";
import {MessageType} from "../../../shared/types/msg";

export default <IrcEventHandler>function (irc, network) {
	const client = this;

	irc.on("unknown command", function (command) {
		let target = network.getLobby();

		// Do not display users own name
		if (command.params.length > 0 && command.params[0] === network.irc.user.nick) {
			command.params.shift();
		}

		// Check the length again because we may shift the nick above
		if (command.params.length > 0) {
			// If this numeric starts with a channel name that exists
			// put this message in that channel
			const channel = network.getChannel(command.params[0]);

			if (typeof channel !== "undefined") {
				target = channel;
			}
		}

		if (command.hostname?.endsWith(".twitch.tv") && handleTwitch(command, target)) {
			return;
		}

		target.pushMessage(
			client,
			new Msg({
				type: MessageType.UNHANDLED,
				command: command.command,
				params: command.params,
			}),
			true
		);
	});

	// Twitch's custom commands and tags (https://dev.twitch.tv/docs/chat/irc/).
	// Returns true when the command was handled and needs no generic display.
	function handleTwitch(command, target: Chan) {
		const notice = (nick: string, text: string) =>
			target.pushMessage(
				client,
				new Msg({type: MessageType.NOTICE, from: {nick, mode: ""}, text}),
				true
			);

		switch (command.command) {
			case "USERSTATE":
				return true;

			case "ROOMSTATE":
				if (target === network.getLobby()) {
					return false;
				}

				target.topic = Object.keys(command.tags)
					.filter((x) => x !== "room-id" && Number(command.tags[x]) > 0)
					.sort()
					.join(" ");
				client.emit("topic", {chan: target.id, topic: target.topic});
				return true;

			case "CLEARCHAT":
				if (command.params[1]) {
					notice(command.command, command.params[1]);
				}

				return true;

			case "CLEARMSG":
				if (command.params[1]) {
					notice(command.command, `${command.tags.login}: ${command.params[1]}`);
				}

				return true;

			case "USERNOTICE":
				for (const text of [command.tags["system-msg"], command.params[1]]) {
					if (text) {
						notice(command.tags.login || command.command, text);
					}
				}

				return true;
		}

		return false;
	}
};
