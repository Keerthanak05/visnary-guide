# 🧭 Bilingual Vision Assistant  
### Real-time Object & Navigation Describer for Blind People (Kannada + English)

---

## 📌 Overview  
Blind and visually impaired individuals face challenges in safely navigating their surroundings.  
This project is an **AI-powered assistant** that uses a camera to:  
- Detect **objects & obstacles** in real time  
- Generate **deep scene descriptions**  
- Provide **audio narration** in both **Kannada** and **English**  

By offering **bilingual feedback**, the system is accessible to both English and Kannada-speaking communities, improving inclusivity and independence.

---

## 🎯 Features  
✅ Real-time object detection (chair, person, car, stairs, door, etc.)  
✅ Navigation cues with directions (left, right, ahead)  
✅ Deep scene description with contextual details  
✅ Dual-language audio feedback (Kannada + English)  
✅ Mobile-friendly deployment (TF-Lite/ONNX)  

---

## 🛠️ Tech Stack  
- **Computer Vision**: YOLOv5 / YOLOv8, OpenCV  
- **Image Captioning**: BLIP / ViT-GPT2 / Transformers  
- **NLP (Translation)**: MarianMT / IndicTrans2 / Google Translate API  
- **Text-to-Speech**: gTTS / Coqui TTS / Native Android TTS (Kannada + English)  
- **Deployment**: Python prototype → TF-Lite/ONNX for mobile app  

---

## ⚙️ How It Works  
1. **Capture Input** – User takes a photo or live camera feed.  
2. **Object Detection** – Detects objects & obstacles with YOLO.  
3. **Scene Description** – Generates a caption (e.g., *“A person is standing two meters ahead near a chair.”*).  
4. **Translation** – Converts the caption into Kannada using a translation model.  
5. **Speech Output** – Plays back the description in **Kannada** and/or **English**.  

---

