import os
from dotenv import load_dotenv
load_dotenv(dotenv_path="../.env")

# Allow Claude Code SDK to run inside a Claude Code session
os.environ.pop("CLAUDECODE", None)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from claude_code_sdk import query, ClaudeCodeOptions, AssistantMessage
import json
import asyncio
import uuid

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

SYSTEM_PROMPT = "You are a helpful AI assistant. Keep responses concise."

# In-memory conversation history: conversation_id -> list of {"role": str, "content": str}
conversations: dict[str, list[dict[str, str]]] = {}


class ChatRequest(BaseModel):
    message: str
    conversation_id: str | None = None


def build_prompt(history: list[dict[str, str]], current_message: str) -> str:
    prompt = ""
    for msg in history:
        role = msg["role"].upper()
        prompt += f"{role}: {msg['content']}\n\n"
    prompt += f"USER: {current_message}\n\nRespond to the user's latest message."
    return prompt


async def get_claude_response(prompt: str) -> str:
    response_text = ""
    async for message in query(
        prompt=prompt,
        options=ClaudeCodeOptions(
            max_turns=1,
            system_prompt=SYSTEM_PROMPT,
        ),
    ):
        if isinstance(message, AssistantMessage):
            for block in message.content:
                if hasattr(block, "text"):
                    response_text += block.text
    return response_text


@app.get("/api/health")
async def health():
    return {"status": "ok"}


@app.post("/api/chat")
async def chat(req: ChatRequest):
    conv_id = req.conversation_id or str(uuid.uuid4())
    if conv_id not in conversations:
        conversations[conv_id] = []

    prompt = build_prompt(conversations[conv_id], req.message)
    response_text = await get_claude_response(prompt)

    conversations[conv_id].append({"role": "user", "content": req.message})
    conversations[conv_id].append({"role": "assistant", "content": response_text})

    return {"response": response_text, "conversation_id": conv_id}


@app.post("/api/chat/stream")
async def chat_stream(req: ChatRequest):
    conv_id = req.conversation_id or str(uuid.uuid4())
    if conv_id not in conversations:
        conversations[conv_id] = []

    prompt = build_prompt(conversations[conv_id], req.message)

    async def generate_sse():
        response_text = await get_claude_response(prompt)

        # Store in conversation history
        conversations[conv_id].append({"role": "user", "content": req.message})
        conversations[conv_id].append({"role": "assistant", "content": response_text})

        # Send conversation_id first
        yield f"data: {json.dumps({'conversation_id': conv_id})}\n\n"

        # Stream word by word
        words = response_text.split(" ")
        for i, word in enumerate(words):
            token = word if i == 0 else " " + word
            yield f"data: {json.dumps({'token': token})}\n\n"
            await asyncio.sleep(0.02)

        yield f"data: {json.dumps({'done': True})}\n\n"

    return StreamingResponse(generate_sse(), media_type="text/event-stream")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8080)
