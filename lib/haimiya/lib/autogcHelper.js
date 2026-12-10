// cr: Abdul MD
/**
 * © Kureza MD — Abdul MD V1
 * Created by Kureza
 */

const fs = require('fs');
const moment = require('moment-timezone');
const { resolveDbPath, writeJsonSync } = require('../../atomic');

const jadwalFile = resolveDbPath('jadwalgc.json');

const pesanClose = `╭┈┈⬡「 ɢʀᴜᴘ ᴅɪᴛᴜᴛᴜᴘ 」
┃ ✧ ᴍᴏᴅᴇ : Sirf Admin
┃ ✧ sᴛᴀᴛᴜs : Group Closed Automatic
┃ ✧ ᴡᴀᴋᴛᴜ : @waqt
╰┈┈┈┈┈┈┈┈┈⬡`;

const pesanOpen = `╭┈┈⬡「 ɢʀᴜᴘ ᴅɪʙᴜᴋᴀ 」
┃ ✧ ᴍᴏᴅᴇ : Sab Member
┃ ✧ sᴛᴀᴛᴜs : Group Opened Automatic
┃ ✧ ᴡᴀᴋᴛᴜ : @waqt
╰┈┈┈┈┈┈┈┈┈⬡`;

const pesanCloseCustom = `╭┈┈⬡「 ɢʀᴜᴘ ᴅɪᴛᴜᴛᴜᴘ 」
┃ ✧ ᴍᴏᴅᴇ : Sirf Admin
┃ ✧ sᴛᴀᴛᴜs : Group Closed Automatic
┃ ✧ ᴡᴀᴋᴛᴜ : @waqt
┃ ✧ ɪɴꜰᴏ : @paigham
╰┈┈┈┈┈┈┈┈┈⬡`;

const pesanOpenCustom = `╭┈┈⬡「 ɢʀᴜᴘ ᴅɪʙᴜᴋᴀ 」
┃ ✧ ᴍᴏᴅᴇ : Sab Member
┃ ✧ sᴛᴀᴛᴜs : Group Opened Automatic
┃ ✧ ᴡᴀᴋᴛᴜ : @waqt
┃ ✧ ɪɴꜰᴏ : @paigham
╰┈┈┈┈┈┈┈┈┈⬡`;

function loadJadwal() {
    try {
        if (fs.existsSync(jadwalFile)) {
            return JSON.parse(fs.readFileSync(jadwalFile));
        }
    } catch (e) {}
    return {};
}

function saveJadwal(data) {
    try {
        writeJsonSync(jadwalFile, data, 2);
    } catch (e) {}
}

module.exports = {
    loadJadwal,
    saveJadwal,
    pesanClose,
    pesanOpen,
    pesanCloseCustom,
    pesanOpenCustom
};
