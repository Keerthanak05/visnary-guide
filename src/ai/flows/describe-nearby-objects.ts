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

const DescribeNearbyObjectsOutputSchema = z.object({
  audioDataUri: z.string().describe('The audio description of the scene as a data URI.'),
});
export type DescribeNearbyObjectsOutput = z.infer<typeof DescribeNearbyObjectsOutputSchema>;

export async function describeNearbyObjects(input: DescribeNearbyObjectsInput): Promise<DescribeNearbyObjectsOutput> {
  return describeNearbyObjectsFlow(input);
}

const objectDetectionPrompt = ai.definePrompt({
  name: 'objectDetectionPrompt',
  input: {schema: DescribeNearbyObjectsInputSchema},
  output: {schema: z.string().describe('A text description of the objects detected in the image.')},
  prompt: `You are an AI assistant designed to help visually impaired users understand their surroundings.
  Analyze the image provided and describe the objects you see in a concise and clear manner.
  Focus on providing information that would be most helpful for navigation and avoiding obstacles.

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
    const {text} = await objectDetectionPrompt(input);

    const { media } = await ai.generate({
      model: 'googleai/gemini-2.5-flash-preview-tts',
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Algenib' },
          },
        },
      },
      prompt: text
    });
    if (!media) {
      throw new Error('no media returned');
    }
    const audioBuffer = Buffer.from(
      media.url.substring(media.url.indexOf(',') + 1),
      'base64'
    );
    return {
      audioDataUri: 'data:audio/wav;base64,' + (await toWav(audioBuffer)),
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
