import api from './axios';

export const listConversations = async () => {
  const response = await api.get('/client/messages/conversations');
  return response.data;
};

export const createConversation = async (payload) => {
  const response = await api.post('/client/messages/conversations', payload);
  return response.data;
};

export const listMessages = async (conversationId, params = {}) => {
  const response = await api.get(`/client/messages/conversations/${conversationId}/messages`, {
    params,
  });
  return response.data;
};

export const sendMessage = async (conversationId, body) => {
  const response = await api.post(`/client/messages/conversations/${conversationId}/messages`, {
    body,
  });
  return response.data;
};
