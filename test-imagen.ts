import { GoogleGenAI } from "@google/genai";

async function main() {
  try {
    const response = await fetch("https://image.pollinations.ai/prompt/cat?nologo=true");
    console.log(response.status);
  } catch (err: any) {
    console.error(err);
  }
}
main();
