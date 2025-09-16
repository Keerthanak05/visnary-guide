'use server';

/**
 * @fileOverview An AI agent that describes nearby objects to assist visually impaired users.
 *
 * - describeNearbyObjects - A function that takes an image and returns a description of the objects detected.
 * - DescribeNearbyObjectsInput - The input type for the describeNearbyObjects function.
 * - DescribeNearbyObjectsOutput - The return type for the describeNearbyObjects function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import wav from 'wav';

const DescribeNearbyObjectsInputSchema = z.object({
  photoDataUri: z
    .string()
    .describe(
      "A photo of the surrounding environment, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type DescribeNearbyObjectsInput = z.infer<typeof DescribeNearbyObjectsInputSchema>;

const ObjectDescriptionSchema = z.object({
  objects: z.array(z.object({
    name: z.string().describe("The name of the object."),
    description: z.string().describe("A brief description of the object's location and state."),
    isObstacle: z.boolean().describe("Whether the object is a potential obstacle for navigation."),
    distance: z.string().describe("Estimated distance from the user (e.g., 'close', 'medium', 'far').")
  })).describe("A list of objects detected in the image."),
  summary: z.string().describe("A concise summary of the scene to provide overall context.")
});

const DescribeNearbyObjectsOutputSchema = z.object({
  text: z.string().describe("The full text description of the scene."),
  summary: z.string().describe("A concise summary of the scene."),
  objects: z.array(z.object({
    name: z.string(),
    description: z.string(),
    isObstacle: z.boolean(),
    distance: z.string(),
  })).describe("A list of detected objects."),
  audioDataUri: z.string().describe('The audio description of the scene as a data URI.'),
  kannadaAudioDataUri: z.string().describe('The Kannada audio description of the scene as a data URI.'),
  prioritizedObjects: z.array(z.object({
    label: z.string(),
    reason: z.string(),
  })).optional().describe("A list of objects prioritized for audible output."),
});
export type DescribeNearbyObjectsOutput = z.infer<typeof DescribeNearbyObjectsOutputSchema>;

export async function describeNearbyObjects(input: DescribeNearbyObjectsInput): Promise<DescribeNearbyObjectsOutput> {
  return describeNearbyObjectsFlow(input);
}

const objectDetectionPrompt = ai.definePrompt({
  name: 'objectDetectionPrompt',
  input: {schema: DescribeNearbyObjectsInputSchema},
  output: {schema: ObjectDescriptionSchema},
  prompt: `You are an AI assistant designed to help visually impaired users understand their surroundings.
  Analyze the image provided and describe the objects you see in a structured format.
  Focus on providing information that is most helpful for navigation and safety.

  1.  **Identify Key Objects:** List the most prominent objects in the scene.
  2.  **Describe Location:** For each object, describe its position (e.g., "in front of you," "to your left," "on the floor").
  3.  **Assess Obstacles:** Determine if each object is a potential obstacle to movement (e.g., a chair in the path, a low-hanging sign).
  4.  **Estimate Distance:** Categorize the distance of each object as 'close', 'medium', or 'far'.
  5.  **Provide a Summary:** Give a brief, one-sentence summary of the overall scene (e.g., "You are in a living room with a sofa and a coffee table," or "You are on a sidewalk with a bicycle parked to your right.").

  Image: {{media url=photoDataUri}}
  `,
});

const describeNearbyObjectsFlow = ai.defineFlow(
  {
    name: 'describeNearbyObjectsFlow',
    inputSchema: DescribeNearbyObjectsInputSchema,
    outputSchema: DescribeNearbyObjectsOutputSchema,
  },
  async input => {
    const {output} = await objectDetectionPrompt(input);
    if (!output) {
      throw new Error('Failed to get a description from the model.');
    }
    
    let descriptionText = output.summary;
    if(output.objects && output.objects.length > 0) {
      const objectDescriptions = output.objects.map(obj => `${obj.name} ${obj.description}`).join('. ');
      descriptionText = `${output.summary}. You see: ${objectDescriptions}`;
    }
    
    const { text: kannadaText } = await ai.generate({
      prompt: `Translate the following text to Kannada. Only provide the translation, nothing else:\n\n${descriptionText}`
    });

    if (!kannadaText) {
      throw new Error('Failed to translate to Kannada.');
    }
    
    const [englishAudioResponse, kannadaAudioResponse] = await Promise.all([
        ai.generate({
            model: 'googleai/gemini-2.5-flash-preview-tts',
            config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Algenib' } },
                },
            },
            prompt: descriptionText
        }),
        ai.generate({
            model: 'googleai/gemini-2.5-flash-preview-tts',
            config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Achernar' } },
                },
            },
            prompt: kannadaText
        })
    ]);

    const englishAudio = englishAudioResponse.media;
    if (!englishAudio) {
      throw new Error('no english media returned');
    }

    const kannadaAudio = kannadaAudioResponse.media;
    if (!kannadaAudio) {
        throw new Error('no kannada media returned');
    }
    
    const [englishAudioWav, kannadaAudioWav] = await Promise.all([
        toWav(Buffer.from(englishAudio.url.substring(englishAudio.url.indexOf(',') + 1), 'base64')),
        toWav(Buffer.from(kannadaAudio.url.substring(kannadaAudio.url.indexOf(',') + 1), 'base64'))
    ]);
    
    return {
      text: descriptionText,
      summary: output.summary,
      objects: output.objects,
      audioDataUri: 'data:audio/wav;base64,' + englishAudioWav,
      kannadaAudioDataUri: 'data:audio/wav;base64,' + kannadaAudioWav,
    };
  }
);

async function toWav(
  pcmData: Buffer,
  channels = 1,
  rate = 24000,
  sampleWidth = 2
): Promise<string> {
  return new Promise((resolve, reject) => {
    const writer = new wav.Writer({
      channels,
      sampleRate: rate,
      bitDepth: sampleWidth * 8,
    });

    let bufs = [] as any[];
    writer.on('error', reject);
    writer.on('data', function (d) {
      bufs.push(d);
    });
    writer.on('end', function () {
      resolve(Buffer.concat(bufs).toString('base64'));
    });

    writer.write(pcmData);
    writer.end();
  });
}
