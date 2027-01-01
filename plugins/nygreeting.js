const { cmd } = require('../command');
const config = require('../config');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Database File Path
const DB_PATH = path.join(__dirname, '../ny2027_db.json');

// Default Configuration & Data
const DEFAULT_DB = {
    enabled: true,
    alwaysOnline: String(config.ALWAYS_ONLINE).toLowerCase() === 'true',
    videoNoteUrl: "https://github.com/Official-Nethmina/Database/raw/refs/heads/main/WhatsApp%20Video%202027-01-01%20at%2008.22.49.mp4",
    imageUrl: "https://pomf2.lain.la/f/edkkpe65.jpg",
    greetingText: `✨🎆 *සුභ නව වසරක් වේවා 2027!* 🎆✨
🎉 *Happy New Year 2027, {name}!* 🎉

ලැබුවා වූ 2027 නව වසර ඔබටත් ඔබේ පවුලේ සැමටත් නිරෝගී සුවය, සතුට, සාමය සහ සියලු පැතුම් ඉටුවන සුබම සුබ නව වසරක් වේවා! 🌟💖

Wishing you and your loved ones joy, good health, peace, and endless success throughout 2027! 🥂✨

> © ᴩᴏᴡᴇʀᴇᴅ ʙʏ ɴᴇᴛʜᴍɪɴᴀ ᴏꜰᴄ ᴄᴏᴍᴍᴜɴɪᴛʏ 👨🏻‍💻 ||`,
    wishReceivedCount: 0,
    greetingsSentCount: 0,
    greetedUsers: []
};

function loadDB() {
    try {
        if (!fs.existsSync(DB_PATH)) {
            fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
            return { ...DEFAULT_DB };
        }
        const raw = fs.readFileSync(DB_PATH, 'utf-8').trim();
        if (!raw) {
            fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
            return { ...DEFAULT_DB };
        }
        const parsed = JSON.parse(raw);
        return {
            ...DEFAULT_DB,
            ...parsed,
            enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_DB.enabled,
            alwaysOnline: typeof parsed.alwaysOnline === 'boolean' ? parsed.alwaysOnline : DEFAULT_DB.alwaysOnline,
            videoNoteUrl: parsed.videoNoteUrl || DEFAULT_DB.videoNoteUrl,
            imageUrl: parsed.imageUrl || DEFAULT_DB.imageUrl,
            greetingText: parsed.greetingText || DEFAULT_DB.greetingText,
            wishReceivedCount: Number(parsed.wishReceivedCount) || 0,
            greetingsSentCount: Number(parsed.greetingsSentCount) || 0,
            greetedUsers: Array.isArray(parsed.greetedUsers) ? parsed.greetedUsers : []
        };
    } catch (e) {
        fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
        return { ...DEFAULT_DB };
    }
}

function saveDB(data) {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

// Helper: Download media as Buffer using axios (bypasses Baileys undici SocketError & follows GitHub redirects)
async function downloadBuffer(url) {
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 30000,
        maxRedirects: 10,
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': '*/*'
        }
    });
    return Buffer.from(res.data);
}

// Anti-Spam Lock
const processingLocks = new Set();

// Wish Keywords (Case-insensitive)
const WISH_KEYWORDS = ["happy", "new", "year", "සුභ", "සුබ", "වේවා"];

// ==========================================
// 1. AUTO-GREETING & PRESENCE LISTENER
// ==========================================
async function onMessage(conn, mek) {
    try {
        if (!mek || !mek.message) return;

        const db = loadDB();

        // Always Online ON නම් හැම message එකකදීම online ('available') තබා ගනී
        if (db.alwaysOnline) {
            await conn.sendPresenceUpdate('available');
        }

        const from = mek.key.remoteJid;
        if (!from) return;

        // Rule 4: Inbox Only (Groups, Status, Channels ignore කරනවා)
        if (from.endsWith('@g.us') || from === 'status@broadcast' || from.endsWith('@newsletter')) {
            return;
        }

        // තමන්ම යවන messages (fromMe) ignore කරනවා
        if (mek.key.fromMe) return;

        // Extract Message Body
        const msgType = Object.keys(mek.message)[0];
        const body = String(
            (msgType === 'conversation' ? mek.message.conversation :
            msgType === 'extendedTextMessage' ? mek.message.extendedTextMessage?.text :
            msgType === 'imageMessage' ? mek.message.imageMessage?.caption :
            msgType === 'videoMessage' ? mek.message.videoMessage?.caption : '') || ''
        );

        if (!body) return;

        const prefix = config.PREFIX || '.';
        if (body.startsWith(prefix)) return;

        if (!db.enabled) return;

        // Rule 3: Keyword Check
        const lowerBody = body.toLowerCase();
        const isWish = WISH_KEYWORDS.some(keyword => lowerBody.includes(keyword));
        if (!isWish) return;

        // Wish Received Count එක 1කින් වැඩි කරනවා
        db.wishReceivedCount += 1;
        saveDB(db);

        // Rule 2: Anti-Spam Check
        if (db.greetedUsers.includes(from) || processingLocks.has(from)) {
            return;
        }

        processingLocks.add(from);

        try {
            // Wish එක ආවම Online ('available') කියලා පෙන්නනවා
            await conn.sendPresenceUpdate('available', from);
            await conn.readMessages([mek.key]);

            // ආපු wish message එකට "🎉" react කරනවා
            await conn.sendMessage(from, {
                react: { text: '🎉', key: mek.key }
            });

            // 1. පළමුව Video Note (PTV) එක Buffer එකක් විදියට download කරලා නිකන්ම යවනවා (Unquoted)
            if (db.videoNoteUrl) {
                try {
                    await conn.sendPresenceUpdate('recording', from);
                    const vidBuffer = await downloadBuffer(db.videoNoteUrl);
                    await conn.sendMessage(from, {
                        video: vidBuffer,
                        mimetype: 'video/mp4',
                        ptv: true
                    });
                } catch (vidErr) {
                    console.error('NY Video Note Download/Send Error:', vidErr.message);
                }
            }

            // Typing indicator + delay
            await conn.sendPresenceUpdate('composing', from);
            await new Promise(resolve => setTimeout(resolve, 1200));

            // 2. දෙවනුව Sender name replacement + Image Buffer + Caption (Reply/Quote කරලා යවනවා)
            const senderName = mek.pushName || "Friend";
            const safeTemplate = String(db.greetingText || DEFAULT_DB.greetingText);
            const finalCaption = safeTemplate
                .replace(/{name}/gi, senderName)
                .replace(/{sendername}/gi, senderName);

            const imgBuffer = await downloadBuffer(db.imageUrl || DEFAULT_DB.imageUrl);

            const sentMsg = await conn.sendMessage(from, {
                image: imgBuffer,
                caption: finalCaption
            }, { quoted: mek });

            // යවපු greeting message එකටත් "🎉" react කරනවා
            if (sentMsg && sentMsg.key) {
                await conn.sendMessage(from, {
                    react: { text: '🎉', key: sentMsg.key }
                });
            }

            // Database update
            const updatedDB = loadDB();
            if (!updatedDB.greetedUsers.includes(from)) {
                updatedDB.greetedUsers.push(from);
            }
            updatedDB.greetingsSentCount += 1;
            saveDB(updatedDB);

        } catch (err) {
            console.error('NY Greeting Send Error:', err);
        } finally {
            processingLocks.delete(from);
            await conn.sendPresenceUpdate('paused', from);
            await new Promise(resolve => setTimeout(resolve, 1000));

            // Always Online OFF නම් විතරක් greeting එකෙන් පස්සේ Offline ('unavailable') වෙනවා
            const latestDB = loadDB();
            if (!latestDB.alwaysOnline) {
                await conn.sendPresenceUpdate('unavailable');
            } else {
                await conn.sendPresenceUpdate('available');
            }
        }
    } catch (e) {
        console.error('NY onMessage Error:', e);
    }
}

// ==========================================
// 2. OWNER COMMANDS
// ==========================================

// Command 1: Menu (.nymenu)
cmd({
    pattern: "nymenu",
    desc: "New Year 2027 Auto-Greeting Commands Menu",
    category: "owner",
    filename: __filename
}, async (nethmina, mek, m, { from, reply, isOwner }) => {
    if (!isOwner) return reply("❌ මෙම command එක භාවිතා කළ හැක්කේ Bot Owner හට පමණි.");
    const db = loadDB();
    const prefix = config.PREFIX || '.';

    const menuText = `╭━━━〔 *🎆 NY 2027 AUTO-GREETING MENU 🎆* 〕━━━╮
┃
┃ 🤖 *Greeting:* ${db.enabled ? '🟢 Active' : '🔴 Disabled'}
┃ 🌐 *Always Online:* ${db.alwaysOnline ? '🟢 ON (Always Online)' : '🕵️ OFF (Stealth Last Seen)'}
┃ 📥 *Wishes Received:* ${db.wishReceivedCount}
┃ 📤 *Greetings Sent:* ${db.greetingsSentCount}
┃
┃ 📋 *COMMANDS & USAGE:*
┃
┃ 1️⃣ *${prefix}nymenu*
┃    ↳ සියලුම NY Greeting commands සහ usage බලන්න.
┃
┃ 2️⃣ *${prefix}alwaysonline* on / off
┃    ↳ Always Online mode එක On හෝ Off කරන්න.
┃
┃ 3️⃣ *${prefix}setnymsg* <new text>
┃    ↳ Greeting message එක වෙනස් කරන්න.
┃    _(Sender ගේ නම වැටෙන්න *{name}* යොදන්න)_
┃
┃ 4️⃣ *${prefix}setnyimg* <image url>
┃    ↳ Greeting image URL එක වෙනස් කරන්න.
┃
┃ 5️⃣ *${prefix}setnyvid* <video url>
┃    ↳ Greeting Video Note URL එක වෙනස් කරන්න.
┃
┃ 6️⃣ *${prefix}nypreview*
┃    ↳ දැනට set කරලා තියෙන Video Note + Greeting එක බලන්න.
┃
┃ 7️⃣ *${prefix}nystats*
┃    ↳ Wishes ආපු සහ Greetings යවපු Live Count එක.
┃
┃ 8️⃣ *${prefix}nytoggle* on / off
┃    ↳ Auto-greeting system එක On හෝ Off කරන්න.
┃
┃ 9️⃣ *${prefix}nyreset* <number හෝ all>
┃    ↳ කෙනෙක්ට ආයෙත් greeting යවන්න lock එක reset කරන්න.
┃
╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━╯
> © ᴩᴏᴡᴇʀᴇᴅ ʙʏ ɴᴇᴛʜᴍɪɴᴀ ᴏꜰᴄ ᴄᴏᴍᴍᴜɴɪᴛʏ 👨🏻‍💻 ||`;

    await nethmina.sendMessage(from, { text: menuText }, { quoted: mek });
});

// Command 2: Always Online On/Off (.alwaysonline)
cmd({
    pattern: "alwaysonline",
    alias: ["online"],
    desc: "Turn Always Online mode On or Off",
    category: "owner",
    filename: __filename
}, async (nethmina, mek, m, { q, reply, isOwner }) => {
    if (!isOwner) return reply("❌ මෙම command එක භාවිතා කළ හැක්කේ Bot Owner හට පමණි.");
    const prefix = config.PREFIX || '.';
    const db = loadDB();

    if (q.toLowerCase() === 'on') {
        db.alwaysOnline = true;
        saveDB(db);
        await nethmina.sendPresenceUpdate('available');
        reply('🟢 *Always Online: ON*\nදැන් bot නිතරම Online කියලා පෙන්නනවා.');
    } else if (q.toLowerCase() === 'off') {
        db.alwaysOnline = false;
        saveDB(db);
        await nethmina.sendPresenceUpdate('unavailable');
        reply('🕵️ *Always Online: OFF (Stealth Mode)*\nදැන් ඔයා offline ඉන්න වෙලාවට Last Seen පේනවා. Wish එකක් ආවම විතරක් online වෙලා greeting එක යවනවා.');
    } else {
        reply(`⚙️ *Current Status:* ${db.alwaysOnline ? '🟢 ON' : '🕵️ OFF'}\n\nභාවිතය: *${prefix}alwaysonline on* හෝ *${prefix}alwaysonline off*`);
    }
});

// Command 3: Update Greeting Message (.setnymsg)
cmd({
    pattern: "setnymsg",
    desc: "Update New Year greeting message text",
    category: "owner",
    filename: __filename
}, async (nethmina, mek, m, { from, q, reply, isOwner }) => {
    if (!isOwner) return reply("❌ මෙම command එක භාවිතා කළ හැක්කේ Bot Owner හට පමණි.");
    const prefix = config.PREFIX || '.';
    if (!q) {
        return reply(`❌ කරුණාකර අලුත් Greeting Message එක ඇතුළත් කරන්න.\n\n*උදාහරණ:*\n${prefix}setnymsg ✨ සුභ නව වසරක් වේවා {name}! 🎉`);
    }
    const db = loadDB();
    db.greetingText = q;
    saveDB(db);
    reply(`✅ *Greeting Message එක සාර්ථකව update කළා!*\n\nයවන විදිය බලන්න *${prefix}nypreview* ගහන්න.`);
});

// Command 4: Update Greeting Image URL (.setnyimg)
cmd({
    pattern: "setnyimg",
    desc: "Update New Year greeting image URL",
    category: "owner",
    filename: __filename
}, async (nethmina, mek, m, { from, q, reply, isOwner }) => {
    if (!isOwner) return reply("❌ මෙම command එක භාවිතා කළ හැක්කේ Bot Owner හට පමණි.");
    const prefix = config.PREFIX || '.';
    if (!q || !q.startsWith('http')) {
        return reply(`❌ කරුණාකර නිවැරදි Image URL එකක් දෙන්න.\n\n*උදාහරණ:*\n${prefix}setnyimg https://pomf2.lain.la/f/edkkpe65.jpg`);
    }
    const db = loadDB();
    db.imageUrl = q.trim();
    saveDB(db);
    reply(`✅ *Greeting Image URL එක සාර්ථකව update කළා!*\n🔗 ${db.imageUrl}`);
});

// Command 5: Update Video Note URL (.setnyvid)
cmd({
    pattern: "setnyvid",
    desc: "Update New Year greeting video note URL",
    category: "owner",
    filename: __filename
}, async (nethmina, mek, m, { from, q, reply, isOwner }) => {
    if (!isOwner) return reply("❌ මෙම command එක භාවිතා කළ හැක්කේ Bot Owner හට පමණි.");
    const prefix = config.PREFIX || '.';
    if (!q || !q.startsWith('http')) {
        return reply(`❌ කරුණාකර නිවැරදි Video URL එකක් දෙන්න.\n\n*උදාහරණ:*\n${prefix}setnyvid https://github.com/Official-Nethmina/Database/raw/refs/heads/main/WhatsApp%20Video%202027-01-01%20at%2008.22.49.mp4`);
    }
    const db = loadDB();
    db.videoNoteUrl = q.trim();
    saveDB(db);
    reply(`✅ *Greeting Video Note URL එක සාර්ථකව update කළා!*\n🎥 ${db.videoNoteUrl}`);
});

// Command 6: Preview Greeting (.nypreview)
cmd({
    pattern: "nypreview",
    desc: "Preview current New Year video note and greeting message",
    category: "owner",
    filename: __filename
}, async (nethmina, mek, m, { from, reply, isOwner }) => {
    if (!isOwner) return reply("❌ මෙම command එක භාවිතා කළ හැක්කේ Bot Owner හට පමණි.");
    const db = loadDB();
    const sampleName = mek.pushName || "Nethmina";
    const safeTemplate = String(db.greetingText || DEFAULT_DB.greetingText);
    const previewCaption = safeTemplate
        .replace(/{name}/gi, sampleName)
        .replace(/{sendername}/gi, sampleName);

    try {
        // 1. Video Note preview (unquoted)
        if (db.videoNoteUrl) {
            const vidBuffer = await downloadBuffer(db.videoNoteUrl);
            await nethmina.sendMessage(from, {
                video: vidBuffer,
                mimetype: 'video/mp4',
                ptv: true
            });
        }

        // 2. Image + Greeting message preview (quoted)
        const imgBuffer = await downloadBuffer(db.imageUrl || DEFAULT_DB.imageUrl);
        await nethmina.sendMessage(from, {
            image: imgBuffer,
            caption: `🔍 *[GREETING PREVIEW]*\n\n${previewCaption}`
        }, { quoted: mek });
    } catch (err) {
        reply(`❌ Preview error: ${err.message}`);
    }
});

// Command 7: Live Stats (.nystats)
cmd({
    pattern: "nystats",
    desc: "View live count of wishes received and greetings sent",
    category: "owner",
    filename: __filename
}, async (nethmina, mek, m, { from, reply, isOwner }) => {
    if (!isOwner) return reply("❌ මෙම command එක භාවිතා කළ හැක්කේ Bot Owner හට පමණි.");
    const db = loadDB();
    const statsMsg = `📊 *NEW YEAR 2027 LIVE STATS* 📊

📥 *Wishes Received:* ${db.wishReceivedCount}
📤 *Greetings Sent:* ${db.greetingsSentCount}
👤 *Total Greeted Chats:* ${db.greetedUsers.length}
🌐 *Always Online:* ${db.alwaysOnline ? '🟢 ON' : '🕵️ OFF'}
⚙️ *Auto Greeting:* ${db.enabled ? '🟢 ON' : '🔴 OFF'}

_Note: Anti-spam active — එක chat එකකට යන්නේ එක greeting එකක් පමණි._`;

    await nethmina.sendMessage(from, { text: statsMsg }, { quoted: mek });
});

// Command 8: Toggle On/Off (.nytoggle)
cmd({
    pattern: "nytoggle",
    desc: "Turn Auto New Year Greeting On or Off",
    category: "owner",
    filename: __filename
}, async (nethmina, mek, m, { q, reply, isOwner }) => {
    if (!isOwner) return reply("❌ මෙම command එක භාවිතා කළ හැක්කේ Bot Owner හට පමණි.");
    const prefix = config.PREFIX || '.';
    const db = loadDB();
    if (q.toLowerCase() === 'on') {
        db.enabled = true;
        saveDB(db);
        reply('🟢 *Auto New Year Greeting: ON*');
    } else if (q.toLowerCase() === 'off') {
        db.enabled = false;
        saveDB(db);
        reply('🔴 *Auto New Year Greeting: OFF*');
    } else {
        reply(`භාවිතය: *${prefix}nytoggle on* හෝ *${prefix}nytoggle off*`);
    }
});

// Command 9: Reset User Lock (.nyreset)
cmd({
    pattern: "nyreset",
    desc: "Reset greeted user lock",
    category: "owner",
    filename: __filename
}, async (nethmina, mek, m, { q, reply, isOwner }) => {
    if (!isOwner) return reply("❌ මෙම command එක භාවිතා කළ හැක්කේ Bot Owner හට පමණි.");
    const prefix = config.PREFIX || '.';
    const db = loadDB();
    if (q.toLowerCase() === 'all') {
        db.greetedUsers = [];
        saveDB(db);
        reply('♻️ සියලුම chats වල lock එක reset කළා.');
    } else if (q) {
        const targetJid = q.replace(/[^0-9]/g, '') + '@s.whatsapp.net';
        db.greetedUsers = db.greetedUsers.filter(u => u !== targetJid);
        saveDB(db);
        reply(`♻️ ${q} සඳහා greeting lock එක reset කළා.`);
    } else {
        reply(`භාවිතය: *${prefix}nyreset 9477xxxxxxx* හෝ *${prefix}nyreset all*`);
    }
});

module.exports = { onMessage };
