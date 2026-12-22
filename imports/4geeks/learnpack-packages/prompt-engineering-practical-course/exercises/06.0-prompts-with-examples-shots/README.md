---
readingTime:
  minutes: 3.624
  words: 906
fkglResult: 8.02
---

# `06.0` - Prompts with Examples (Shots)

Hey there, prompt engineers! In the last few lessons, we’ve explored how to structure prompts using delimiters and how to ask AI to take on specific roles. Now, let’s take your skills up a notch by learning how to guide AI with examples. This technique, often called "shots," helps the AI understand exactly what you’re looking for by showing it the kind of output you expect. Ready to dive into zero-shot, one-shot, and few-shot prompting? Let’s get started!

## What Are "Shots" in Prompting?

In prompt engineering, "shots" refer to the examples you include in your prompt to guide the AI’s response. These examples act like a blueprint, showing the AI the style, format, or tone you want. There are three main types:

- **Zero-Shot Prompting**: No examples are provided. You simply describe what you want, relying on the AI’s pre-existing knowledge. For example, "Write a haiku about nature." The AI guesses based on its training.
- **One-Shot Prompting**: You provide a single example of the desired input-output pair. This gives the AI a clear hint about what you’re after.
- **Few-Shot Prompting**: You include multiple examples (usually 2-5) to demonstrate a pattern or style. This is especially useful for complex tasks or when you want consistency.

Including examples helps the AI mimic the desired style or format, making responses more accurate and tailored to your needs. Let’s see how this works in practice!

## 📋 Why Examples Matter

AI models learn from patterns, and providing examples in your prompt is like giving them a quick lesson on what you want. Whether it’s matching a specific tone, formatting text a certain way, or solving a problem in a particular style, examples reduce guesswork. They’re especially powerful when the task is nuanced or when zero-shot prompting doesn’t quite hit the mark.

Think of it like teaching a friend to cook a dish: describing the recipe (zero-shot) might work, but showing them a picture of the finished dish (one-shot) or cooking it together a few times (few-shot) makes the result much closer to what you envisioned.

## 🛠️ Hands-On Activity: Understanding Shot Types

Let’s break down how each type of prompting works with a simple task—writing product descriptions. Follow along and notice how the AI’s output improves with examples. You can try these prompts yourself later, but for now, let’s analyze the structure.

### Step 1: Zero-Shot Prompting (No Examples)

**Prompt**: "Write a short product description for a reusable water bottle."

**Expected Outcome**: The AI will likely write a generic description based on its training, like: "This reusable water bottle is perfect for staying hydrated on the go. Made from durable materials, it keeps your drinks cold for hours." It’s fine, but it might not match a specific tone or style you’re aiming for.

**Why It Works**: Zero-shot relies entirely on the AI’s built-in knowledge. It’s quick but can be hit-or-miss for specialized tasks.

### Step 2: One-Shot Prompting (Single Example)

**Prompt**: "Write a short product description for a reusable water bottle. Here’s an example for a similar product:  
- Coffee Mug: ‘Sip sustainably with this eco-friendly coffee mug, crafted from bamboo and designed to keep your brew hot for hours. Perfect for eco-conscious commuters!’  
Now write a description for the water bottle in a similar eco-friendly tone."

**Expected Outcome**: The AI will likely adopt the eco-friendly tone from the example, producing something like: "Stay hydrated with this eco-friendly water bottle, made from recycled materials to keep your drinks cool all day. Ideal for green-minded adventurers!"

**Why It Works**: One example gives the AI a clear reference point for tone and style, improving relevance over zero-shot.

### Step 3: Few-Shot Prompting (Multiple Examples)

**Prompt**: "Write a short product description for a reusable water bottle. Here are some examples of the style I’m looking for:  
- Coffee Mug: ‘Sip sustainably with this eco-friendly coffee mug, crafted from bamboo and designed to keep your brew hot for hours. Perfect for eco-conscious commuters!’  
- Lunch Box: ‘Pack green with this sustainable lunch box, made from recycled plastic. Keep meals fresh while saving the planet—one bite at a time!’  
- Tote Bag: ‘Carry with care using this eco-friendly tote bag, woven from organic cotton. Stylish, strong, and kind to the earth!’  
Now write a description for the water bottle in the same eco-friendly, punchy style."

**Expected Outcome**: The AI will closely follow the pattern, likely writing: "Hydrate responsibly with this eco-friendly water bottle, built from recycled materials to keep drinks cool for hours. A must-have for planet-loving explorers!"

**Why It Works**: Multiple examples reinforce the pattern, helping the AI nail the tone, structure, and key themes consistently.

## 💡 Key Takeaway

Using examples in your prompts—whether one or a few—can dramatically improve the AI’s ability to deliver what you’re looking for. Zero-shot is great for quick, simple tasks, but when precision matters, one-shot and few-shot prompting are your go-to tools. The more specific and relevant your examples, the better the AI can mimic the desired output.

## Wrapping Up & Reflection

Awesome work exploring the power of examples in prompting! You’ve learned how zero-shot, one-shot, and few-shot techniques can shape AI responses to match your vision. Take a moment to think: How could you use examples in a real-world task, like writing emails or creating content? In the next lesson, you’ll get hands-on practice crafting your own few-shot prompt. Keep up the momentum—you’re doing great!