const { cmd } = require("../command");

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

function stripDevice(jid = "") {
    return jid.split(":")[0];
}

function resolveRawTargetJid(mek, from, isGroup) {
    const ctx = mek.message?.extendedTextMessage?.contextInfo;
    if (ctx?.participant) return stripDevice(ctx.participant);
    if (Array.isArray(ctx?.mentionedJid) && ctx.mentionedJid.length > 0) {
        return stripDevice(ctx.mentionedJid[0]);
    }
    if (isGroup) return stripDevice(mek.key.participant || from);
    return stripDevice(from);
}

async function resolvePhoneJidAndLabel(conn, mek, from, isGroup, rawJid) {
    let jid = stripDevice(rawJid || "");

    // 1. Already a normal WhatsApp phone JID
    if (jid.endsWith("@s.whatsapp.net")) {
        const num = jid.split("@")[0];
        return { mentionJid: jid, tagText: `@${num}` };
    }

    // 2. Try Baileys LID mapping repository if present
    if (jid.endsWith("@lid")) {
        try {
            const lidRepo = conn.signalRepository?.lidMapping;
            if (lidRepo?.getPNForLID) {
                const pn = await lidRepo.getPNForLID(jid);
                if (pn) {
                    const cleanPn = stripDevice(pn);
                    const pnJid = cleanPn.includes("@") ? cleanPn : `${cleanPn}@s.whatsapp.net`;
                    return { mentionJid: pnJid, tagText: `@${pnJid.split("@")[0]}` };
                }
            }
        } catch (_) {}

        // 3. Check group metadata participants for matching lid -> jid/phoneNumber
        if (isGroup) {
            try {
                const meta = await conn.groupMetadata(from);
                const match = (meta?.participants || []).find(
                    (p) => stripDevice(p.id) === jid || stripDevice(p.lid || "") === jid
                );
                if (match) {
                    const candidate = stripDevice(match.phoneNumber || match.jid || match.id || "");
                    if (candidate.endsWith("@s.whatsapp.net")) {
                        return { mentionJid: candidate, tagText: `@${candidate.split("@")[0]}` };
                    }
                }
            } catch (_) {}
        }

        // 4. Fallback if WhatsApp only exposes LID (avoid ugly @868687... digits)
        const quotedName =
            mek.message?.extendedTextMessage?.contextInfo?.participantAlt ||
            mek.pushName ||
            "Love";
        return { mentionJid: jid, tagText: quotedName };
    }

    const num = jid.split("@")[0];
    return { mentionJid: jid, tagText: num ? `@${num}` : "Love" };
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
    if (!isOwner) return;

    const rawTargetJid = resolveRawTargetJid(mek, from, isGroup);
    const { mentionJid, tagText } = await resolvePhoneJidAndLabel(
        conn,
        mek,
        from,
        isGroup,
        rawTargetJid
    );
    const mentions = mentionJid ? [mentionJid] : [];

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

        // 7. Final message with resolved mention & footer
        await sleep(700);
        const finalText =
            `💖 *I  L O V E  Y O U*\n\n` +
            `${ART_ROWS.join("\n")}\n\n` +
            `✨ \`𝐈  ♥️  Y O U   M A N I K A ${tagText}\` ✨\n` +
            `> 🎀 *T R U E  L O V E !* 💖\n\n` +
            `> © ᴩᴏᴡᴇʀᴇᴅ ʙʏ ɴᴇᴛʜᴍɪɴᴀ ᴏꜰᴄ ᴄᴏᴍᴍᴜɴɪᴛʏ 👨🏻‍💻 ||`;

        await editMsg(conn, from, statusMsg.key, finalText, mentions);
        await reactCycle(conn, from, statusMsg.key, emojiIdx++);
    } catch (err) {
        console.error("Love Surprise Plugin Error:", err);
    }
});
