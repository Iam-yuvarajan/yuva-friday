function isContextRememberCommand(message) {
    const text = message.trim().toLowerCase();

    return (
        text === "remember it" ||
        text === "remember that" ||
        text === "remember this" ||
        text === "remember it." ||
        text === "remember that." ||
        text === "remember this."
    );
}

function isRememberCommand(message) {
    const text = message.trim().toLowerCase();

    if (isContextRememberCommand(message)) {
        return true;
    }

    return (
        text.startsWith("remember that ") ||
        text.startsWith("remember ") ||
        text.startsWith("save this ") ||
        text.startsWith("save that ") ||
        text.startsWith("don't forget ") ||
        text.startsWith("do not forget ")
    );
}

function extractMemory(message) {
    let memory = message.trim();

    const prefixes = [
        "remember that ",
        "remember ",
        "save this ",
        "save that ",
        "don't forget ",
        "do not forget "
    ];

    const lower = memory.toLowerCase();

    for (const prefix of prefixes) {
        if (lower.startsWith(prefix)) {
            memory = memory.substring(
                prefix.length
            );

            break;
        }
    }

    return memory
        .trim()
        .replace(/[.!?]+$/, "");
}
