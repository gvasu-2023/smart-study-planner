const axios = require("axios");

const generateAISchedule = async (subjects, studyHoursPerDay) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is missing");
    }

    const prompt = `
You are an AI Study Planner.

Generate a study schedule in STRICT JSON format.

Rules:
- Prioritize subjects with nearest exam date
- Balance workload per day
- Do not exceed ${studyHoursPerDay} hours per day
- Each task duration must be between 30–90 minutes
- Output ONLY JSON

Format:
{
  "YYYY-MM-DD": [
    {
      "subjectName": "...",
      "topic": "...",
      "duration": number
    }
  ]
}

Subjects:
${JSON.stringify(subjects)}
`;

    const response = await axios.post(
      `https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ]
      }
    );

    let text = response.data.candidates[0].content.parts[0].text;

    // Clean JSON if wrapped
    text = text.replace(/```json|```/g, "").trim();

    const parsed = JSON.parse(text);

    return parsed;

  } catch (error) {
    console.error("❌ Gemini Error:", error.response?.data || error.message);
    throw error;
  }
};

module.exports = { generateAISchedule };
