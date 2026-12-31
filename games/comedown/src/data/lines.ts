export type LinePool = Record<string, string[]>;

export const LINES: LinePool = {
  dealer_greet: [
    "Yo, you lookin' rough, fam. I got that wake-up special.",
    "Cash talks. Your face looks like it forgot how.",
    "Don't breathe on my product with that sick-dog energy.",
    "I sell dreams by the baggie. Nightmares free with purchase.",
    "You again? Bro your calendar is just 'fiend' on repeat.",
    "Step up. Step quick. Step like you got somewhere to be.",
  ],
  dealer_sell: [
    "Pleasure doin' business. Don't die on my block, bad for branding.",
    "That's premium sidewalk champagne. Sip responsibly... nah.",
    "You bought the good stuff. Or the okay stuff. I forget which.",
    "Receipts? Naw. Memory problems? That's a you issue.",
  ],
  dealer_broke: [
    "Broke and fiending? That's a TED Talk waiting to happen.",
    "Come back when your pockets stop ghosting me.",
    "I don't take IOUs, vibes, or 'my guy' stories.",
  ],
  cop_reveal: [
    "Surprise, sunshine. Hands where I can invent charges.",
    "Undercover? More like underpaid. Still gotcha though.",
    "You're under arrest for looking like a bad decision.",
    "Badge says 'gotcha.' Face says 'overtime please.'",
    "Freeze! Or jog casually while I radio for backup.",
  ],
  cop_chase: [
    "Stop resisting my cardio goals!",
    "I ran track in '09 and I WILL romanticize that!",
    "Dispatch, suspect is fleeing on purpose!",
  ],
  cop_arrest: [
    "You have the right to remain crispy. Anything you say can and will be meme'd.",
    "Welcome to the van. Wi-Fi password is 'nope'.",
  ],
  rival_greet: [
    "Wrong block, wrong night, wrong face.",
    "This corner got a HOA and you ain't paid dues.",
    "I don't do introductions. I do introductions to concrete.",
    "You smell like competition and bad cologne.",
  ],
  rival_fight: [
    "Catch these hands! They're free-range!",
    "I'm about to rearrange your facial ZIP code!",
    "Swing soft and I'll mock soft!",
  ],
  rival_lose: [
    "Okay okay — my ribs filed a complaint.",
    "Tell my mom I died doing dumb stuff. She'll believe it.",
  ],
  worker_greet: [
    "Hey sugar — you look like you need a fade-to-black.",
    "Company? Or you just collecting weird life stories?",
    "I don't sell product. I sell temporary plot armor.",
    "My rates are reasonable. My patience is not.",
  ],
  worker_hookup: [
    "Alright. Lights down. Pretend this is cinema.",
    "Fade to black in 3... 2... don't overthink it.",
    "That'll be cash. Dignity not included.",
  ],
  worker_decline: [
    "Suit yourself. My calendar's full of people with money.",
    "More for me to ignore later then.",
  ],
  buyer_greet: [
    "You holding? My brain is buffering.",
    "I got cash that wants to become a bad idea.",
    "Sell me something that makes Tuesday make sense.",
  ],
  buyer_buy: [
    "Bless up. Or damn up. Whatever this is.",
    "If this is oregano I'm haunting your Netflix.",
  ],
  buyer_refuse: [
    "You ain't holding? Then why we talking, philosopher?",
  ],
  civilian_bark: [
    "Don't look at me like that, I got a bus to miss.",
    "This city smells like hot garbage and ambition.",
    "My cousin said this block was 'up and coming.' Liar.",
    "Sir this is a sidewalk, not your character arc.",
  ],
  steal_success: [
    "Light fingers, heavy conscience. Perfect combo.",
    "Yoink. Capitalism is a contact sport.",
  ],
  steal_fail: [
    "HE TOUCHED MY POCKET ENERGY!",
    "Thief! Or aggressively curious stranger!",
  ],
  scrap_pickup: [
    "Another chunk of somebody's dreams.",
    "Metal is metal. Dignity is optional.",
  ],
  scrap_sell: [
    "Scrapyard pays in 'barely enough.' Classic.",
    "Congratulations, you recycled crime into brunch money.",
  ],
  store_rob: [
    "Empty the register or I start quoting policy!",
    "This is a stickup. Tips are appreciated.",
  ],
  store_clerk: [
    "Cameras? Broken. Courage? Also broken. Take it.",
    "Bro I make $11/hr. I'm not dying for Hot Cheetos.",
  ],
  gang_recruit: [
    "Say less. I always wanted a toxic workplace with walking.",
    "I'm in. Do we get jackets? Please say jackets.",
    "Aight. But if we die, I haunt the group chat.",
  ],
  gang_bark: [
    "Boss moving weird again.",
    "I got your back. And your bad decisions.",
    "We look like a LinkedIn for felonies.",
  ],
  player_use: [
    "Okay. Brain's back online. Barely.",
    "Ahh. Temporary immortality unlocked.",
  ],
  player_hurt: [
    "Ow — that one's going in the memoir.",
    "Rib check failed.",
  ],
  ambient_npc: [
    "L train late again. Personality trait at this point.",
    "Anybody seen my dignity? Last seen near 79th.",
    "Sodium lights hit different when you're broke.",
    "If the alley could talk it'd ask for rent.",
  ],
};

export function pickLine(key: keyof typeof LINES | string): string {
  const pool = LINES[key] ?? LINES.civilian_bark;
  return pool[Math.floor(Math.random() * pool.length)]!;
}
