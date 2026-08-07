import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { linksApi } from '../services/api.js';
import toast from 'react-hot-toast';

export function useLinks(params = {}) {
  return useQuery({
    queryKey: ['links', params],
    queryFn: () => linksApi.list(params).then((r) => r.data),
    staleTime: 30_000,
  });
}

export function useLink(id) {
  return useQuery({
    queryKey: ['link', id],
    queryFn: () => linksApi.get(id).then((r) => r.data),
    enabled: !!id,
  });
}

export function useCreateLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => linksApi.create(data).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['links'] });
      toast.success('Link created successfully!');
    },
    onError: (err) => {
      toast.error(err.response?.data?.error || 'Failed to create link');
    },
  });
}

export function useUpdateLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }) => linksApi.update(id, data).then((r) => r.data),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['links'] });
      qc.invalidateQueries({ queryKey: ['link', vars.id] });
      toast.success('Link updated!');
    },
    onError: (err) => toast.error(err.response?.data?.error || 'Failed to update link'),
  });
}

export function useDeleteLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => linksApi.delete(id).then((r) => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['links'] });
      toast.success('Link deleted');
    },
    onError: (err) => toast.error(err.response?.data?.error || 'Failed to delete link'),
  });
}
