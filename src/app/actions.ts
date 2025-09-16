'use server';

import { describeNearbyObjects } from '@/ai/flows/describe-nearby-objects';
import { z } from 'zod';

const processImageSchema = z.object({
  photoDataUri: z.string().startsWith('data:'),
});

export async function processImage(input: { photoDataUri: string }) {
  const validatedInput = processImageSchema.safeParse(input);

  if (!validatedInput.success) {
    return { error: 'Invalid input: Photo data URI is required.' };
  }

  try {
    const result = await describeNearbyObjects(validatedInput.data);
    return { 
      audioDataUri: result.audioDataUri,
      text: result.text,
      summary: result.summary,
      objects: result.objects
    };
  } catch (e) {
    console.error(e);
    return { error: 'Failed to process image due to a server error.' };
  }
}
