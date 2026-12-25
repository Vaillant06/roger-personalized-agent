let us create a web application that runs locally on my machine using ollama models we discussed before.

Tasks it should perform:
1. Coding (asking syntax and giving code to asked question)
2. pdf/image upload and explain or give answer to it
3. live web search that works only when online and finds results for the asked query.

Model use methods:
Auto qwen2.5-coder:3b / qwen2.5vl:3b routing
automatic url detection when given url link

requirements:
a chat based web application
should have light and dark mode
should be able to select model along with auto
save chat and continue on it
temporary chat that deletes on refresh

design:
1. the screen should have main chatting space and left side bar
2. sidebar should have the app name: 
3. then it should have chat history with recents as the header for the section. it should be three dots button on the right end of each chat that has rename and delete option 
4. at the bottom it should display my username which on clikcing opens the personalization option as a modal.
5. the personalization modal should have:
		option to call the user with the set name
		section to describe about the user that the model uses it to relate.
		option to delete the uploaded images or pdf if stored in memory
6. the main screen should have the chat.
7. On main screen, left side should be agent's reply and right side should be mine.
8. the typing box should have plus option to:
	upload image/pdf
9.jst above the typing bar, top right should have web search toggle that works only when online (switched on by default)
10. right end of the typing bar should have button to select the model with its full name with hint on when it works the best (auto to route based on query, qwen for image/pdf, coder for coding task)	
11. temporary chat button on the top right of the page

ux:
1.should display message when success or fail 
2. should show time elapsed when agent thinks near the agent icon near it.
3. should display a short msg what the agent is doing when working/thinking
4. should be able to stop the agent work by clicking pause button replacing the send button on type bar
5. the chat should be scrollable but the webpage stays at 100vh.
6. the chat name should be able to modify (by default use the first context of the chat to name it) when clicked three dots(option button)
7. should show how many tokens it used for the particular task below its name and above the reply
8. able to close and open the sidebar

ui (should be compatible for for both mobile and laptop):
1. dark mode:
	use black for background, dark grey for sidebar, orange for icons and buttons and white for texts
   light mode:
   	use white for bg, light grey for sidebar, orange for icons and buttons, black for text
2. all the sections should be rounded rectangular with padding
3. green / red  for success / failed respectively on top right as a toaster)


techstack:
1.react + js (use bs + bs icons for css)
2.fastapi
3.dockerized container to serve the entire application
4.sqlite db with uploads/ separate and path stored on db


first read this draft and come up with a final plan. I will create a repo and share it. then you start building. 
