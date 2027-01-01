const fs = require('fs');
if (fs.existsSync('config.env')) require('dotenv').config({ path: './config.env' });

function convertToBool(text, fault = 'true') {
    return text === fault ? true : false;
}
module.exports = {
SESSION_ID: process.env.SESSION_ID || "qzwWwT6J#yEwsuV0G3360Lb8VrjeMm1lymolNaekwVk_pnWuRCWU",
ALIVE_IMG: process.env.ALIVE_IMG || "https://github.com/Nethmina-dev/BOT-DATA/blob/main/Logo/ChatGPT%20Image%20Mar%2018,%202026,%2005_47_58%20PM.png?raw=true",
OWNER_NUMBER: process.env.OWNER_NUMBER || "94760860835",
OWNER_NAME: process.env.OWNER_NAME || "Bhashitha Nethmina",
PREFIX: process.env.PREFIX || "!", 
AUTO_STATUS_SEEN: process.env.AUTO_STATUS_SEEN || "true",
AUTO_STATUS_REACT: process.env.AUTO_STATUS_REACT || "true",
AUTO_CALL_REJECT: process.env.AUTO_CALL_REJECT || "true",
ANTI_EDIT: process.env.ANTI_EDIT || "true",
OWNER_REACT: process.env.OWNER_REACT || "false",
AUTO_READ: process.env.AUTO_READ || "commands", // (options: all, commands, none)
FORWARD_STATUS: process.env.FORWARD_STATUS || "false",
WORK_TYPE: process.env.WORK_TYPE || 'inbox',
ALWAYS_ONLINE: process.env.ALWAYS_ONLINE || "false",
AUTO_VOICE: process.env.AUTO_VOICE || "false", // default on වෙලා තියෙන්න

};
