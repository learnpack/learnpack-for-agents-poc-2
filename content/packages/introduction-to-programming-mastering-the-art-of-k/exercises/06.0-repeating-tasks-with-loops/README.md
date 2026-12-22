---
readingTime:
  minutes: 1.852
  words: 463
fkglResult: 5.85
---

# 06.0 Repeating Tasks with Loops

Loops are your new tool for making programs work smarter, not harder. They allow you to repeat actions efficiently and control when those repetitions start and stop. 

With loops, you can design instructions that handle tasks of any size without getting stuck or writing the same steps over and over.

## What Are Loops? 





 



A **loop** is a way to tell a machine to do something repeatedly until a certain condition is met. Instead of writing the same instruction many times, you write it once and tell the machine how many times or under what conditions to repeat it. 





Imagine you have a pile of dishes to wash. Instead of saying "wash dish 1," "wash dish 2," and so on, you can say:

```pseudocode
WHILE there are dishes to wash DO
    wash one dish
END WHILE
```

This means: keep washing dishes one by one until there are no dishes left.

## Types of Loops

There are two common types of loops you'll use:

- **For Loop**: Repeat a specific number of times.

  Example: Clap your hands 5 times.

  ```pseudocode
  FOR count FROM 1 TO 5 DO
      clap hands
  END FOR
  ```

- **While Loop**: Repeat while a condition is true.

  Example: Keep running while you are not tired.

  ```pseudocode
  WHILE not tired DO
      keep running
  END WHILE
  ```

## Avoiding Endless Loops

Loops are powerful but can cause problems if they never stop. This is called an **infinite loop** or "black hole."

For example:

```pseudocode
WHILE hungry DO
    eat
END WHILE
```

If you never get full, this loop never ends!

### How to Fix It

Make sure something inside the loop changes the condition:

```pseudocode
WHILE hungry DO
    eat
    IF full THEN
        hungry = false
    END IF
END WHILE
```

Here, eating eventually makes you full, so the loop stops.

## Why Use Loops?

Loops save time and effort. They help you:

- Automate repetitive tasks.
- Write cleaner, shorter instructions.
- Handle tasks of any size, even if you don't know how many times in advance.

## Summary

- **Loops** repeat actions based on counts or conditions.
- **For loops** repeat a set number of times.
- **While loops** repeat while a condition remains true.
- Always include a way to stop your loops to avoid infinite repetition.
---

