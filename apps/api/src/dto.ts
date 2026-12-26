import type { GarmentAnalysis, PatternParams } from '@tailor/shared';
import type { Photo, Project, User } from '@prisma/client';
import type { PhotoDto, ProjectDto, UserDto } from '@tailor/shared';

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toPhotoDto(projectId: string, photo: Photo): PhotoDto {
  return {
    id: photo.id,
    kind: photo.kind,
    originalName: photo.originalName,
    mimeType: photo.mimeType,
    size: photo.size,
    url: `/api/projects/${projectId}/photos/${photo.id}/file`,
    createdAt: photo.createdAt.toISOString(),
  };
}

export function toProjectDto(project: Project & { photos: Photo[] }): ProjectDto {
  return {
    id: project.id,
    title: project.title,
    garmentType: project.garmentType,
    status: project.status,
    analysis: (project.analysis as GarmentAnalysis | null) ?? null,
    params: (project.params as PatternParams | null) ?? null,
    photos: [...project.photos]
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((p) => toPhotoDto(project.id, p)),
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}
