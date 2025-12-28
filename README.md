# Smart Medicine Dispenser with Facial Recognition

A hardware + software system designed to automate medication schedules and ensure the right person receives the right dose. It secures dispensing by verifying the user’s face before triggering the mechanism.

## How It Works
- The Arduino handles physical pill dispensing using a servo motor and buzzer feedback.
- An ESP32-CAM captures an image when a dispense request is made and sends it to the backend for facial verification.
- A FastAPI backend manages schedules, runs recognition checks via a MobileFaceNet model, and decides whether to allow dispensing.
- A web dashboard is used to set medication schedules and manage registered users.

## Goal of the Project
To build an end-to-end system that blends IoT hardware, backend infrastructure, and lightweight AI models into a real-world assistive tool. The project focuses on security, automation, and practical application of ML inside a physical device workflow.

## Why This Matters
Medication mistakes and missed doses are common, especially for elderly or dependent patients. This system attempts to solve that using automation, identity verification, and scheduled control — demonstrating how software + AI can improve healthcare reliability in everyday settings.
