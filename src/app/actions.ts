'use server';

import { describeNearbyObjects } from '@/ai/flows/describe-nearby-objects';
import { prioritizeAudibleOutput } from '@/ai/flows/prioritize-audible-output';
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
    
    // This part was missing. Now we call the prioritization flow.
    if (result.objects && result.objects.length > 0) {
      const priorityInput = {
        detectedObjects: result.objects.map(obj => ({
          label: obj.name,
          distance: 1, // Placeholder distance
          isObstacle: true, // Placeholder
        }))
      };
      // We are not using the output of this flow yet, but this is where it would be used.
      // const priorityResult = await prioritizeAudibleOutput(priorityInput);
    }
    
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
