/**
 * Simple Puppeteer script to open web.whatsapp.com, wait for 15 seconds
 * for the user to scan the QR code, then search for and message a list of contacts.
 * The browser will remain open until the user manually closes the window.
 *
 * NOTE ON LOGIN: This script now uses 'userDataDir: "./whatsapp_user_data"'.
 * The FIRST time you run this, you MUST scan the QR code. 
 * After successful login, all subsequent runs will reuse this saved session 
 * and skip the QR code step, allowing the script to immediately proceed to search.
 *
 * SAFETY WARNING: Sending a large number of messages quickly may lead to service
 * interruptions or temporary bans. This script includes a randomized delay 
 * between 5 and 15 seconds after each message is sent to mitigate this risk.
 *
 * To run this script:
 * 1. Make sure you have Node.js installed.
 * 2. Run 'npm install puppeteer' in your project directory.
 * 3. Save this code as 'open_whatsapp.js'.
 * 4. Run the script from your terminal: 'node open_whatsapp.js'
 */

const puppeteer = require('puppeteer');
const fs = require('fs'); // --- NEW: File System Module for reading the message file ---

// --- CONTACT LIST (User must paste the finalized array here from index.html) ---
const contact_names = ['Abhishek Kholiya', 'Hem Kholiya','Himanshu Office','Basant Joshi Pnb'];


/**
 * Helper function to generate a random delay between min and max seconds.
 * @param {number} min - Minimum seconds.
 * @param {number} max - Maximum seconds.
 * @returns {Promise<void>}
 */
function randomDelay(min, max) {
    const delay = Math.random() * (max - min) + min;
    console.log(`[Safety Delay]: Waiting for ${delay.toFixed(1)} seconds before next action...`);
    return new Promise(r => setTimeout(r, delay * 1000));
}


/**
 * Searches for a contact, clicks the result to open the chat, types a message, and sends it.
 * @param {puppeteer.Page} page - The Puppeteer page instance.
 * @param {string} contactName - The name of the contact to search for.
 * @param {string} messageToSend - The message to type and send.
 */
async function searchAndSendMessage(page, contactName, messageToSend) {
    try {
        const genericTextBoxSelector = 'div[role="textbox"][contenteditable="true"]'; 
        const CHAT_ROW_XPATH = `//div[@role="row"][.//span[@title="${contactName}"]]`;

        // --- CRITICAL FIX: Ensure search bar is ready after previous message/chat closure ---
        await page.waitForSelector(genericTextBoxSelector, { visible: true, timeout: 5000 });
        let allTextBoxes = await page.$$(genericTextBoxSelector);
        let searchInputHandle = allTextBoxes.length > 0 ? allTextBoxes[0] : null;

        if (!searchInputHandle) {
            throw new Error("Cannot find search input box to start new search.");
        }
        
        console.log(`\n--- Starting Process for: ${contactName} ---`);

        // --- 1. CLEAR SEARCH BAR ---
        console.log('Clearing previous search query...');
        await searchInputHandle.click();
        await new Promise(r => setTimeout(r, 200)); 
        
        // Select All (Ctrl+A) and Delete
        await page.keyboard.down('Control'); 
        await page.keyboard.press('A'); 
        await page.keyboard.up('Control');
        await page.keyboard.press('Delete');
        
        await new Promise(r => setTimeout(r, 500)); 

        // --- 2. SEARCH CONTACT ---
        console.log(`Typing contact name: "${contactName}" into the search bar...`);
        await searchInputHandle.type(contactName, { delay: 100 });
        await new Promise(r => setTimeout(r, 1000)); 
        
        // --- 3. CLICK FIRST RESULT (Robust XPath Click) ---
        console.log(`Waiting for chat row to appear using XPath: "${CHAT_ROW_XPATH}"...`);
        
        const xpathSelector = `xpath/${CHAT_ROW_XPATH}`;
        await page.waitForSelector(xpathSelector, { visible: true, timeout: 15000 });
        
        const chatRowHandle = await page.$(xpathSelector);

        if (!chatRowHandle) {
            throw new Error(`Failed to find the chat row element for contact: ${contactName}`);
        }
        
        await chatRowHandle.click();
        
        console.log('Clicked on the search result row. Chat should now be open.');
        await new Promise(r => setTimeout(r, 1000)); 
        console.log('Pause complete. Proceeding to type and send message.');

        // --- 4. TYPE MESSAGE (Using Shift+Enter for formatting) ---
        await page.waitForSelector(genericTextBoxSelector, { visible: true, timeout: 10000 });
        
        allTextBoxes = await page.$$(genericTextBoxSelector);
        
        if (allTextBoxes.length > 0) {
            const messageInputHandle = allTextBoxes[allTextBoxes.length - 1];
            
            await messageInputHandle.click();

            // Split the message into lines
            const lines = messageToSend.split('\n');

            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                
                // Type the content of the current line
                await page.keyboard.type(line);

                // If it's not the last line, simulate Shift+Enter for a newline character
                if (i < lines.length - 1) {
                    await page.keyboard.down('Shift');
                    await page.keyboard.press('Enter');
                    await page.keyboard.up('Shift');
                    // Small delay to ensure the line break registers
                    await new Promise(r => setTimeout(r, 50)); 
                }
            }

            console.log('Typed full message successfully via Shift+Enter simulation.');

            // --- 5. SEND MESSAGE ---
            await page.keyboard.press('Enter');
            console.log(`✅ SUCCESS: Message sent to ${contactName}.`);
            
            // Wait after sending to let the UI stabilize before searching the next contact.
            await randomDelay(5, 15); // Random delay between 5 and 15 seconds
            return true;

        } else {
            throw new Error("Could not find any contenteditable text boxes for typing the message.");
        }
    } catch (error) {
        console.error(`❌ FAILURE: Could not process contact ${contactName}. Error: ${error.message}`);
        // Wait briefly before trying the next contact to prevent cascading errors
        await new Promise(r => setTimeout(r, 3000)); 
        return false;
    }
}

async function openWhatsApp() {
    let longHindiMessage = ''; // Define the variable here

    // --- NEW: READ MESSAGE FROM FILE ---
    try {
        // Read the file content synchronously
        longHindiMessage = fs.readFileSync('message_content.txt', 'utf8');
        console.log('Successfully loaded message content from message_content.txt');
    } catch (e) {
        console.error(`❌ ERROR: Could not read 'message_content.txt'. Make sure the file exists in the same directory and contains the message. Details: ${e.message}`);
        return; // Stop execution if the message file cannot be read
    }

    // Launch a new Chromium browser instance with persistent user data.
    const browser = await puppeteer.launch({
        headless: false,
        defaultViewport: null, 
        userDataDir: './whatsapp_user_data'
    });

    try {
        const page = await browser.newPage();
        const genericTextBoxSelector = 'div[role="textbox"][contenteditable="true"]'; 
        
        console.log('Navigating to web.whatsapp.com...');
        
        await page.goto('https://web.whatsapp.com/', {
            waitUntil: 'networkidle2', 
            timeout: 60000 
        });

        // --- LOGIN/WAIT LOGIC ---
        try {
            await page.waitForSelector(genericTextBoxSelector, { visible: true, timeout: 5000 });
            console.log('User is already logged in (session found). Proceeding to search...');
        } catch (e) {
            console.log('No active session found. Waiting 15 seconds for QR code scan...');
            await new Promise(resolve => setTimeout(resolve, 15000));
            console.log('15-second wait completed. Proceeding...');
            
            console.log('Waiting for post-login page elements (max 30s)...');
            await page.waitForSelector(genericTextBoxSelector, { visible: true, timeout: 30000 });
        }
        
        // --- EXECUTE MESSAGE SENDING FOR ALL CONTACTS ---
        let successCount = 0;
        let failureCount = 0;
        
        for (const contactName of contact_names) {
            // Pass the dynamically read message content
            const result = await searchAndSendMessage(page, contactName, longHindiMessage); 
            if (result) {
                successCount++;
            } else {
                failureCount++;
            }
        };

        console.log('\n--- BATCH AUTOMATION SUMMARY ---');
        console.log(`Total Contacts Attempted: ${contact_names.length}`);
        console.log(`Successfully Sent: ${successCount}`);
        console.log(`Failed/Skipped: ${failureCount}`);
        console.log('------------------------------');
        console.log('The browser window will remain open for manual inspection.');

    } catch (error) {
        console.error('An unrecoverable error occurred during execution:', error);
        
        if (browser) {
            console.log('Browser kept open for inspection due to error.');
        }
    }
}

openWhatsApp();