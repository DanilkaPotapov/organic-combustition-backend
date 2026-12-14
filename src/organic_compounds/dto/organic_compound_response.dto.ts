export class OrganicCompoundResponseDto {
  id: number;
  name: string;
  shortDescription: string | null;
  imageUrl: string | null;
  videoUrl: string | null;
  carbonCount: number | null;
  hydrogenCount: number | null;
  likeCount: number;
  isOwner: 0 | 1;
  isLiked: 0 | 1;
}
