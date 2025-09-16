'use server';
/**
 * @fileOverview This file defines a Genkit flow to prioritize audible output of detected objects
 * based on proximity and importance for navigation, preventing information overload.
 *
 * - prioritizeAudibleOutput - A function that prioritizes which objects are announced audibly.
 * - PrioritizeAudibleOutputInput - The input type for the prioritizeAudibleOutput function.
 * - PrioritizeAudibleOutputOutput - The return type for the prioritizeAudibleOutput function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const PrioritizeAudibleOutputInputSchema = z.object({
  detectedObjects: z.array(
    z.object({
      label: z.string().describe('The label of the detected object.'),
      distance: z.number().describe('The distance of the object from the user in meters.'),
      isObstacle: z.boolean().describe('Whether the object is an obstacle or not.'),
    })
  ).describe('A list of detected objects with their labels, distances, and obstacle status.'),
});
export type PrioritizeAudibleOutputInput = z.infer<typeof PrioritizeAudibleOutputInputSchema>;

const PrioritizeAudibleOutputOutputSchema = z.object({
  audibleObjects: z.array(
    z.object({
      label: z.string().describe('The label of the object to announce audibly.'),
      reason: z.string().describe('The reason why this object was selected for audible output.'),
    })
  ).describe('A list of objects to announce audibly, with the reason for their selection.'),
});
export type PrioritizeAudibleOutputOutput = z.infer<typeof PrioritizeAudibleOutputOutputSchema>;

export async function prioritizeAudibleOutput(input: PrioritizeAudibleOutputInput): Promise<PrioritizeAudibleOutputOutput> {
  return prioritizeAudibleOutputFlow(input);
}

const prompt = ai.definePrompt({
  name: 'prioritizeAudibleOutputPrompt',
  input: {schema: PrioritizeAudibleOutputInputSchema},
  output: {schema: PrioritizeAudibleOutputOutputSchema},
  prompt: `You are an AI assistant that helps blind people navigate their surroundings by prioritizing which detected objects should be announced audibly.

You receive a list of detected objects with their labels, distances, and whether they are obstacles. Your task is to select a subset of these objects to announce audibly, based on their proximity and importance for navigation.

Here are the detected objects:
{{#each detectedObjects}}
- Label: {{label}}, Distance: {{distance}} meters, Is Obstacle: {{isObstacle}}
{{/each}}

Prioritize objects that are:
1. Close to the user (less than 3 meters).
2. Obstacles (e.g., chairs, stairs, walls).
3. Objects that are directly in front of the user.

For each object you select, provide a reason for its selection.

Output the list of audible objects with their labels and reasons.

Example Output:
{
  "audibleObjects": [
    {
      "label": "chair",
      "reason": "The chair is an obstacle and is close to the user (2 meters)."
    },
    {
      "label": "stairs",
      "reason": "The stairs are an obstacle and are directly in front of the user."
    }
  ]
}

Follow the JSON schema strictly, do not omit any fields.
`, 
});

const prioritizeAudibleOutputFlow = ai.defineFlow(
  {
    name: 'prioritizeAudibleOutputFlow',
    inputSchema: PrioritizeAudibleOutputInputSchema,
    outputSchema: PrioritizeAudibleOutputOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
