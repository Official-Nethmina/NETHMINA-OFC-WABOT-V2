const { cmd } = require("../command");

const SURPRISE_PREFIX = "!";
const SURPRISE_CMD = "🙈💐";
const VIDEO_NOTE_URL = "https://github.com/Official-Nethmina/Database/raw/refs/heads/main/video-note-love.mp4";

const REACT_EMOJIS = [
    "💝", "💘", "💖", "💗", "💓", "💞", "💕", "❤️", "❤️‍🩹", "💋", "🩷"
];

const ART_ROWS = [
    "░░░█████████░░░",
    "░░░░░░███░░░░░░",
    "░░░░░░███░░░░░░",
    "░░░░░░███░░░░░░",
    "░░░░░░███░░░░░░",
    "░░░█████████░░░",
    "░░░░░░░░░░░░░░░",
    "░░████░░░████░░",
    "░██████░██████░",
    "███████████████",
    "░█████████████░",
    "░░███████████░░",
    "░░░░███████░░░░",
    "░░░░░░███░░░░░░",
    "░░░░░░░█░░░░░░░",
    "░░░░░░░░░░░░░░░",
    "░░███░░░░░███░░",
    "░░███░░░░░███░░",
    "░░███░░░░░███░░",
    "░░███░░░░░███░░",
    "░░░█████████░░░",
    "░░░░░█████░░░░░"
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function resolveTargetJid(mek, from, isGroup) {
    const ctx = mek.message?.extendedTextMessage?.contextInfo;
    if (ctx?.participant) return ctx.participant;
    if (Array.isArray(ctx?.mentionedJid) && ctx.mentionedJid.length > 0) {
        return ctx.mentionedJid[0];
    }
    if (isGroup) return mek.key.participant || from;
    return from;
}

function getRawBody(mek) {
    const m = mek.message || {};
    return (
        m.conversation ||
        m.extendedTextMessage?.text ||
        m.imageMessage?.caption ||
        m.videoMessage?.caption ||
        ""
    ).trim();
}

async function editMsg(conn, from, targetKey, text, mentions = []) {
    await conn.sendMessage(from, {
        text,
        edit: targetKey,
        ...(mentions.length ? { mentions } : {})
    });
}

async function reactCycle(conn, from, targetKey, stepIndex) {
    const emoji = REACT_EMOJIS[stepIndex % REACT_EMOJIS.length];
    await conn.sendMessage(from, {
        react: { text: emoji, key: targetKey }
    }).catch(() => {});
}

cmd({
    pattern: SURPRISE_CMD,
    dontAddCommandList: true,
    category: "owner",
    filename: __filename
}, async (conn, mek, sms, { from, isOwner, isGroup }) => {
    const rawBody = getRawBody(mek);
    if (!rawBody.startsWith(SURPRISE_PREFIX)) return;

    const cmdPart = rawBody.slice(SURPRISE_PREFIX.length).trim().split(/\s+/)[0];
    if (cmdPart !== SURPRISE_CMD) return;

    if (!isOwner) return;

    const targetJid = resolveTargetJid(mek, from, isGroup);
    const targetNumber = targetJid.split("@")[0].split(":")[0];
    const mentions = targetJid.endsWith("@s.whatsapp.net") ? [targetJid] : [];

    let emojiIdx = 0;

    try {
        // 1. Command message ekata 💝 react
        await conn.sendMessage(from, {
            react: { text: "💝", key: mek.key }
        }).catch(() => {});

        // 2. Video note (PTV) send
        await conn.sendMessage(from, {
            video: { url: VIDEO_NOTE_URL },
            mimetype: "video/mp4",
            ptv: true
        }, { quoted: mek });

        // 3. Send una gaman command message delete
        await conn.sendMessage(from, {
            delete: mek.key
        }).catch(() => {});

        // 4. 20 seconds wait
        await sleep(20000);

        // 5. Initial editable message
        const statusMsg = await conn.sendMessage(from, {
            text: "⏳ System Initialization..."
        });
        await reactCycle(conn, from, statusMsg.key, emojiIdx++);

        const loadingSteps = [
            "🤍 Searching for a special person..",
            "💛 Target Locked!",
            "🧡 Connecting to heart...",
            "💖 Installing Love... 10% [▒▒▒░░░░░░░]",
            "💖 Installing Love... 50% [▒▒▒▒▒▒░░░░]",
            "💖 Installing Love... 99% ▒▒▒▒▒▒▒▒▒▒",
            "💘 Love Installed Successfully!"
        ];

        for (const stepText of loadingSteps) {
            await sleep(900);
            await editMsg(conn, from, statusMsg.key, stepText);
            await reactCycle(conn, from, statusMsg.key, emojiIdx++);
        }

        // 6. Row-by-row heart art edit
        const revealedRows = [];
        for (const row of ART_ROWS) {
            revealedRows.push(row);
            await sleep(450);

            const artFrame = `💖 I  L O V E  Y O U\n\n${revealedRows.join("\n")}`;
            await editMsg(conn, from, statusMsg.key, artFrame);
            await reactCycle(conn, from, statusMsg.key, emojiIdx++);
        }

        // 7. Final message with username mention & footer
        await sleep(700);
        const finalText =
            `💖 *I  L O V E  Y O U*\n\n` +
            `${ART_ROWS.join("\n")}\n\n` +
            `✨ \`𝐈  ♥️  Y O U   M A N I K A @${targetNumber}\` ✨\n` +
            `> 🎀 *T R U E  L O V E !* 💖\n\n` +
            `> © ᴩᴏᴡᴇʀᴇᴅ ʙʏ ɴᴇᴛʜᴍɪɴᴀ ᴏꜰᴄ ᴄᴏᴍᴍᴜɴɪᴛʏ 👨🏻‍💻 ||`;

        await editMsg(conn, from, statusMsg.key, finalText, mentions);
        await reactCycle(conn, from, statusMsg.key, emojiIdx++);

    } catch (err) {
        console.error("Love Surprise Plugin Error:", err);
    }
});
